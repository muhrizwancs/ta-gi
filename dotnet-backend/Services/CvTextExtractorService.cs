using System.IO.Compression;
using System.Text;
using System.Text.RegularExpressions;
using System.Xml.Linq;
using UglyToad.PdfPig;

namespace TalentAcquisition.Api.Services;

public class CvTextExtractorService
{
    private static readonly Regex PrintableAsciiRegex = new(@"[A-Za-z0-9.,;:+#@/\-\s]{4,}", RegexOptions.Compiled);

    public string ExtractText(string? fileName, string? fileBase64)
    {
        if (string.IsNullOrWhiteSpace(fileBase64))
        {
            return string.Empty;
        }

        var cleanBase64 = fileBase64.Contains(',')
            ? fileBase64.Split(',', 2)[1]
            : fileBase64;

        byte[] buffer;
        try
        {
            buffer = Convert.FromBase64String(cleanBase64);
        }
        catch
        {
            return string.Empty;
        }

        var lowerName = (fileName ?? string.Empty).ToLowerInvariant();

        if (lowerName.EndsWith(".pdf"))
        {
            try
            {
                using var document = PdfDocument.Open(buffer);
                var sb = new StringBuilder();
                foreach (var page in document.GetPages())
                {
                    if (!string.IsNullOrWhiteSpace(page.Text))
                    {
                        sb.AppendLine(page.Text);
                    }
                }
                var extracted = sb.ToString().Trim();
                if (!string.IsNullOrWhiteSpace(extracted))
                {
                    return extracted;
                }
            }
            catch
            {
                // Fall back to ASCII chunk scan for minimal/uncompressed PDFs
            }

            var latin1 = Encoding.Latin1.GetString(buffer);
            var pdfChunks = PrintableAsciiRegex.Matches(latin1).Select(m => m.Value);
            return Regex.Replace(string.Join(" ", pdfChunks), @"\s+", " ").Trim();
        }

        if (lowerName.EndsWith(".docx"))
        {
            try
            {
                using var ms = new MemoryStream(buffer);
                using var archive = new ZipArchive(ms, ZipArchiveMode.Read);
                var entry = archive.GetEntry("word/document.xml");
                if (entry != null)
                {
                    using var stream = entry.Open();
                    var xdoc = XDocument.Load(stream);
                    var text = string.Join(" ", xdoc.Descendants().Where(x => x.Name.LocalName == "t").Select(x => x.Value));
                    if (!string.IsNullOrWhiteSpace(text))
                    {
                        return Regex.Replace(text, @"\s+", " ").Trim();
                    }
                }
            }
            catch
            {
                // Fall back below
            }
        }

        if (lowerName.EndsWith(".doc"))
        {
            var utf8 = Encoding.UTF8.GetString(buffer);
            var docChunks = PrintableAsciiRegex.Matches(utf8).Select(m => m.Value);
            return Regex.Replace(string.Join(" ", docChunks), @"\s+", " ").Trim();
        }

        return Encoding.UTF8.GetString(buffer).Trim();
    }
}
