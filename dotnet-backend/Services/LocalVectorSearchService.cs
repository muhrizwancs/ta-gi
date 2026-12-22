using System.Collections.Concurrent;
using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using SmartComponents.LocalEmbeddings;

namespace TalentAcquisition.Api.Services;

public record VectorSearchHit(string Id, double Similarity);

public record SkillSemanticMatch(
    string Skill,
    bool IsMatched,
    bool IsExactMatch,
    double Similarity,
    string? EvidenceSnippet
);

public class LocalVectorSearchService : IDisposable
{
    public const int VectorDimensions = 384;
    private const int MaxCacheEntries = 3000;

    private static readonly Regex SentenceSplitRegex = new(@"(?<=[\.\!\?\;\n])\s+|\r?\n+", RegexOptions.Compiled);
    private static readonly Regex WordSplitRegex = new(@"[a-z0-9.#+\-]+", RegexOptions.Compiled | RegexOptions.IgnoreCase);

    private readonly Lazy<LocalEmbedder?> _embedder;
    private readonly ConcurrentDictionary<string, float[]> _vectorCache = new();
    private string? _initError;

    public LocalVectorSearchService()
    {
        _embedder = new Lazy<LocalEmbedder?>(() =>
        {
            try
            {
                return new LocalEmbedder();
            }
            catch (Exception ex)
            {
                _initError = ex.Message;
                return null;
            }
        }, LazyThreadSafetyMode.ExecutionAndPublication);
    }

    public bool IsNeuralOnnxActive => _embedder.Value != null;
    public string EngineName => IsNeuralOnnxActive
        ? "Local ONNX Neural Embeddings (bge-micro-v2, 384-d)"
        : $"Local Semantic Projection Fallback ({_initError ?? "offline"})";

    public float[] Embed(string text)
    {
        var normalized = NormalizeWhitespace(text);
        if (string.IsNullOrEmpty(normalized))
        {
            return new float[VectorDimensions];
        }

        var cacheKey = ComputeHashKey(normalized);
        if (_vectorCache.TryGetValue(cacheKey, out var cached))
        {
            return cached;
        }

        float[] vec;
        var embedder = _embedder.Value;
        if (embedder != null)
        {
            var emb = embedder.Embed(normalized);
            vec = emb.Values.ToArray();
            NormalizeInPlace(vec);
        }
        else
        {
            vec = ComputeDeterministicFallbackVector(normalized);
        }

        if (_vectorCache.Count >= MaxCacheEntries)
        {
            _vectorCache.Clear();
        }
        _vectorCache.TryAdd(cacheKey, vec);
        return vec;
    }

    public static double CosineSimilarity(ReadOnlySpan<float> a, ReadOnlySpan<float> b)
    {
        var len = Math.Min(a.Length, b.Length);
        if (len == 0) return 0;

        double dot = 0;
        double magA = 0;
        double magB = 0;
        for (int i = 0; i < len; i++)
        {
            dot += a[i] * b[i];
            magA += a[i] * a[i];
            magB += b[i] * b[i];
        }
        if (magA <= 1e-12 || magB <= 1e-12) return 0;
        return Math.Clamp(dot / (Math.Sqrt(magA) * Math.Sqrt(magB)), -1.0, 1.0);
    }

    public double ComputeSimilarity(string textA, string textB)
    {
        if (string.IsNullOrWhiteSpace(textA) || string.IsNullOrWhiteSpace(textB)) return 0;
        var vA = Embed(textA);
        var vB = Embed(textB);
        return CosineSimilarity(vA, vB);
    }

    public List<string> SplitIntoSemanticChunks(string text, int maxWordsPerChunk = 110)
    {
        var clean = NormalizeWhitespace(text);
        if (string.IsNullOrEmpty(clean)) return new List<string>();

        var segments = SentenceSplitRegex.Split(clean)
            .Select(s => s.Trim())
            .Where(s => s.Length >= 4)
            .ToList();

        if (segments.Count == 0)
        {
            segments.Add(clean);
        }

        var chunks = new List<string>();
        var current = new List<string>();
        int wordCount = 0;

        foreach (var seg in segments)
        {
            var words = seg.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
            if (wordCount + words > maxWordsPerChunk && current.Count > 0)
            {
                chunks.Add(string.Join(" ", current));
                // Keep 1 overlapping segment for cross-sentence context continuity
                var lastSeg = current[^1];
                current.Clear();
                if (lastSeg.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length <= 35)
                {
                    current.Add(lastSeg);
                    wordCount = lastSeg.Split(' ', StringSplitOptions.RemoveEmptyEntries).Length;
                }
                else
                {
                    wordCount = 0;
                }
            }
            current.Add(seg);
            wordCount += words;
        }

        if (current.Count > 0)
        {
            chunks.Add(string.Join(" ", current));
        }

        return chunks;
    }

    public List<(string Text, float[] Vector)> BuildResumeChunkVectors(string resumeText)
    {
        var clean = NormalizeWhitespace(resumeText);
        if (string.IsNullOrEmpty(clean)) return new();

        var units = new List<string>();
        units.AddRange(SplitIntoSemanticChunks(clean, 95));

        // Also embed individual lines/sentences/comma-clauses so specific skills/roles match crisply
        var microSegments = SentenceSplitRegex.Split(clean)
            .SelectMany(line => line.Split(new[] { "•", "|", "·" }, StringSplitOptions.RemoveEmptyEntries))
            .Select(s => s.Trim())
            .Where(s => s.Length >= 3)
            .Distinct(StringComparer.OrdinalIgnoreCase);

        foreach (var seg in microSegments)
        {
            if (!units.Contains(seg, StringComparer.OrdinalIgnoreCase))
            {
                units.Add(seg);
            }
            if (units.Count >= 48) break;
        }

        return units.Select(u => (u, Embed(u))).ToList();
    }

    public double ComputeContextualSimilarity(string queryText, string documentText, IReadOnlyList<(string Text, float[] Vector)>? precomputedDocChunks = null)
    {
        if (string.IsNullOrWhiteSpace(queryText) || string.IsNullOrWhiteSpace(documentText)) return 0;

        var queryVec = Embed(queryText);
        var chunks = precomputedDocChunks != null && precomputedDocChunks.Count > 0
            ? precomputedDocChunks
            : BuildResumeChunkVectors(documentText);

        if (chunks.Count == 0)
        {
            return Math.Max(0, CosineSimilarity(queryVec, Embed(documentText)));
        }

        var scores = chunks
            .Select(c => Math.Max(0, CosineSimilarity(queryVec, c.Vector)))
            .OrderByDescending(s => s)
            .ToList();

        var maxSim = scores[0];
        var topAvg = scores.Take(Math.Min(3, scores.Count)).Average();
        return Math.Clamp(maxSim * 0.65 + topAvg * 0.35, 0.0, 1.0);
    }

    public SkillSemanticMatch EvaluateSkillMatch(
        string skill,
        string resumeLower,
        IReadOnlyList<(string Text, float[] Vector)> resumeChunks,
        double semanticThreshold = 0.72)
    {
        var cleanSkill = (skill ?? string.Empty).Trim();
        if (string.IsNullOrEmpty(cleanSkill))
        {
            return new SkillSemanticMatch(cleanSkill, false, false, 0, null);
        }

        var skillLower = cleanSkill.ToLowerInvariant();
        if (ContainsExactSkillOrBoundary(resumeLower, skillLower))
        {
            return new SkillSemanticMatch(cleanSkill, true, true, 1.0, cleanSkill);
        }

        if (resumeChunks.Count == 0)
        {
            return new SkillSemanticMatch(cleanSkill, false, false, 0, null);
        }

        var skillQueryVec = Embed($"Candidate skill and practical experience in {cleanSkill}");
        var rawSkillVec = Embed(cleanSkill);

        double bestSim = 0;
        string? bestSnippet = null;
        foreach (var chunk in resumeChunks)
        {
            var sim1 = CosineSimilarity(skillQueryVec, chunk.Vector);
            var sim2 = CosineSimilarity(rawSkillVec, chunk.Vector);
            var sim = Math.Max(sim1, sim2);
            if (sim > bestSim)
            {
                bestSim = sim;
                bestSnippet = chunk.Text.Length > 100 ? chunk.Text[..100] + "..." : chunk.Text;
            }
        }

        var matched = bestSim >= semanticThreshold;
        return new SkillSemanticMatch(
            Skill: cleanSkill,
            IsMatched: matched,
            IsExactMatch: false,
            Similarity: Math.Round(bestSim, 4),
            EvidenceSnippet: matched ? bestSnippet : null
        );
    }

    public List<VectorSearchHit> FindBestMatches(
        string queryText,
        IEnumerable<(string Id, string Text)> corpus,
        int topK = 5,
        double minSimilarity = 0.0)
    {
        if (string.IsNullOrWhiteSpace(queryText)) return new();
        var qVec = Embed(queryText);

        return corpus
            .Select(item =>
            {
                var docVec = Embed(item.Text);
                var sim = CosineSimilarity(qVec, docVec);
                return new VectorSearchHit(item.Id, Math.Round(sim, 4));
            })
            .Where(h => h.Similarity >= minSimilarity)
            .OrderByDescending(h => h.Similarity)
            .Take(Math.Max(1, topK))
            .ToList();
    }

    private static bool ContainsExactSkillOrBoundary(string textLower, string skillLower)
    {
        if (string.IsNullOrEmpty(textLower) || string.IsNullOrEmpty(skillLower)) return false;
        if (skillLower.Length <= 3 && skillLower.All(char.IsLetterOrDigit))
        {
            return Regex.IsMatch(textLower, $@"\b{Regex.Escape(skillLower)}\b");
        }
        return textLower.Contains(skillLower, StringComparison.Ordinal);
    }

    private static string NormalizeWhitespace(string? text)
    {
        if (string.IsNullOrWhiteSpace(text)) return string.Empty;
        return Regex.Replace(text.Trim(), @"\s+", " ");
    }

    private static string ComputeHashKey(string text)
    {
        var bytes = SHA256.HashData(Encoding.UTF8.GetBytes(text));
        return Convert.ToHexString(bytes);
    }

    private static void NormalizeInPlace(float[] vec)
    {
        double sumSq = 0;
        for (int i = 0; i < vec.Length; i++) sumSq += vec[i] * vec[i];
        if (sumSq <= 1e-12) return;
        var inv = (float)(1.0 / Math.Sqrt(sumSq));
        for (int i = 0; i < vec.Length; i++) vec[i] *= inv;
    }

    private static float[] ComputeDeterministicFallbackVector(string text)
    {
        var vec = new float[VectorDimensions];
        var lower = text.ToLowerInvariant();
        foreach (Match m in WordSplitRegex.Matches(lower))
        {
            var token = m.Value;
            AddHashedFeature(vec, token, 2.0f);
            if (token.Length >= 3)
            {
                for (int i = 0; i <= token.Length - 3; i++)
                {
                    AddHashedFeature(vec, token.Substring(i, 3), 0.7f);
                }
            }
        }
        NormalizeInPlace(vec);
        return vec;
    }

    private static void AddHashedFeature(float[] vec, string feature, float weight)
    {
        uint hash = 2166136261u;
        foreach (var ch in feature)
        {
            hash ^= ch;
            hash *= 16777619u;
        }
        var idx = (int)(hash % VectorDimensions);
        var sign = ((hash >> 31) & 1) == 0 ? 1f : -1f;
        vec[idx] += sign * weight;
    }

    public void Dispose()
    {
        if (_embedder.IsValueCreated)
        {
            _embedder.Value?.Dispose();
        }
    }
}
