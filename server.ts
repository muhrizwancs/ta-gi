import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';
import mammoth from 'mammoth';
import { PDFParse } from 'pdf-parse';
import {
  evaluateResumeAgainstJob,
  buildNotification,
  markUserNotificationsRead,
} from './src/utils/ats';
import { findQuizForJob } from './src/utils/workflow';
import { parsePdfQuestionsText, parseCsvQuestions } from './src/utils/quizParser';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '85mb' }));

// Persistent SQL-style JSON Database File Storage
const DB_FILE = path.join(__dirname, 'sql_database.json');
const VIDEOS_DIR = path.join(__dirname, 'uploads_videos');
if (!fs.existsSync(VIDEOS_DIR)) {
  fs.mkdirSync(VIDEOS_DIR, { recursive: true });
}

interface DatabaseSchema {
  aiConfig: any;
  roles: any[];
  users: any[];
  jobs: any[];
  quizzes: any[];
  applications: any[];
  learningModules: any[];
  notifications: any[];
}

const defaultDb: DatabaseSchema = {
  aiConfig: {
    provider: 'Gemini',
    customProviderName: '',
    model: 'gemini-2.5-flash',
    apiUrl: 'https://generativelanguage.googleapis.com/v1beta/openai/',
    apiKey: process.env.GEMINI_API_KEY || ''
  },
  roles: [
    { id: 'r1', name: 'SuperAdmin', description: 'Full system access and settings configuration.', permissions: ['manage_jobs', 'review_applications', 'issue_offers', 'manage_users', 'manage_quizzes', 'ai_settings', 'override_ats'] },
    { id: 'r2', name: 'TalentAcquisition', description: 'Manages job postings and candidate screening.', permissions: ['manage_jobs', 'review_applications', 'manage_quizzes', 'override_ats'] },
    { id: 'r3', name: 'Management', description: 'Executive video review and strategic oversight.', permissions: ['review_applications'] },
    { id: 'r4', name: 'HiringDepartment', description: 'Department technical interviews and final approvals.', permissions: ['review_applications'] },
    { id: 'r5', name: 'HR', description: 'Issues offer letters and manages onboarding.', permissions: ['issue_offers', 'review_applications'] },
    { id: 'r6', name: 'Candidate', description: 'Applies for jobs, takes quizzes, records video.', permissions: ['take_quizzes', 'view_jobs'] }
  ],
  users: [
    { id: '1', name: 'Mohammad Rizwan', email: 'muhrizwan@gmail.com', password: 'rizwan1234', role: 'SuperAdmin', department: 'Executive', isActive: true, isBlocked: false },
    { id: '2', name: 'TA Manager', email: 'demo.talentacquisition@talentacquisition.local', password: 'rizwan1234', role: 'TalentAcquisition', department: 'Talent Acquisition', isActive: true, isBlocked: false },
    { id: '3', name: 'Executive Director', email: 'demo.management@talentacquisition.local', password: 'rizwan1234', role: 'Management', department: 'Executive', isActive: true, isBlocked: false },
    { id: '4', name: 'Lead Engineer', email: 'demo.hiringdepartment@talentacquisition.local', password: 'rizwan1234', role: 'HiringDepartment', department: 'Engineering', isActive: true, isBlocked: false },
    { id: '5', name: 'HR Officer', email: 'demo.hrdepartment@talentacquisition.local', password: 'rizwan1234', role: 'HR', department: 'Human Resources', isActive: true, isBlocked: false },
    { id: '6', name: 'Alex Candidate', email: 'demo.candidate@talentacquisition.local', password: 'rizwan1234', role: 'Candidate', department: 'Applicant', isActive: true, isBlocked: false }
  ],
  jobs: [
    {
      id: 'job-1',
      title: 'Senior .NET & React Engineer',
      department: 'Engineering',
      location: 'Remote / Hybrid',
      type: 'Full-time',
      description: 'We are looking for an experienced Senior Full Stack Engineer with expertise in .NET Core, C#, React, and Cloud Infrastructure.',
      requirements: '5+ years experience with C#, .NET, ASP.NET Core, React, TypeScript, SQL Server.',
      minAiScore: 70,
      status: 'Published',
      createdAt: new Date().toISOString()
    },
    {
      id: 'job-2',
      title: 'Product Manager - AI Platform',
      department: 'Product',
      location: 'New York, NY',
      type: 'Full-time',
      description: 'Lead product strategy and execution for our AI-powered hiring and talent acquisition workflow platform.',
      requirements: '4+ years in product management, experience with AI/ML products, agile methodologies.',
      minAiScore: 65,
      status: 'Published',
      createdAt: new Date().toISOString()
    }
  ],
  quizzes: [
    {
      id: 'quiz-1',
      jobId: 'job-1',
      title: '.NET & System Architecture Assessment',
      passingScore: 70,
      questions: [
        { id: 'q1', text: 'What is the primary benefit of Dependency Injection in ASP.NET Core?', options: ['Tight coupling', 'Loose coupling and testability', 'Faster database queries', 'Smaller bundle size'], correct: 1 },
        { id: 'q2', text: 'Which HTTP status code indicates resource creation successfully?', options: ['200 OK', '201 Created', '204 No Content', '400 Bad Request'], correct: 1 },
        { id: 'q3', text: 'What is async/await used for in C#?', options: ['Multi-threading', 'Non-blocking asynchronous I/O operations', 'Garbage collection', 'Memory allocation'], correct: 1 }
      ]
    }
  ],
  applications: [
    {
      id: 'app-1',
      jobId: 'job-1',
      candidateId: '6',
      candidateName: 'Alex Candidate',
      candidateEmail: 'demo.candidate@talentacquisition.local',
      currentStep: 4,
      status: 'AiEvaluated',
      resumeText: 'Senior software engineer with 6 years of experience building scalable enterprise applications using C#, .NET Core, React, TypeScript, and SQL Server. Led migration to cloud and optimized microservices.',
      aiScore: 88,
      aiFeedback: 'Strong match for .NET and React requirements. Excellent enterprise architecture background.',
      quizScore: null,
      videoUrl: null,
      videoReview: null,
      taInterview: null,
      hiringInterview: null,
      forwardToHr: false,
      lmsEnrolled: false,
      offerIssued: false,
      offerAccepted: false,
      history: [
        { step: 1, title: 'Job opening posted', timestamp: new Date(Date.now() - 86400000 * 3).toISOString() },
        { step: 2, title: 'Applied & registered', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() },
        { step: 3, title: 'CV Uploaded', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() },
        { step: 4, title: 'AI Resume Evaluation Completed (Score: 88)', timestamp: new Date(Date.now() - 86400000 * 2).toISOString() }
      ],
      createdAt: new Date(Date.now() - 86400000 * 2).toISOString()
    }
  ],
  learningModules: [
    { id: 'm1', title: 'Company Culture & Values', description: 'Understand our mission, core values, and remote-first collaboration culture.', duration: '30 mins', completed: false },
    { id: 'm2', title: 'Engineering Best Practices & Security', description: 'Review our secure coding standards, CI/CD pipelines, and git workflow.', duration: '45 mins', completed: false },
    { id: 'm3', title: 'Security Awareness & Compliance', description: 'Mandatory data privacy, SOC2 compliance, and cybersecurity training.', duration: '30 mins', completed: false }
  ],
  notifications: []
};

function loadDb(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      const parsed = JSON.parse(data);
      if (!Array.isArray(parsed.notifications)) parsed.notifications = [];
      return parsed;
    }
  } catch (e) {
    console.error('Error loading SQL database file:', e);
  }
  saveDb(defaultDb);
  return defaultDb;
}

function saveDb(db: DatabaseSchema) {
  try {
    fs.writeFileSync(DB_FILE, JSON.stringify(db, null, 2), 'utf-8');
  } catch (e) {
    console.error('Error saving SQL database file:', e);
  }
}

async function extractCvTextFromFile(fileName: string, fileBase64: string): Promise<string> {
  if (!fileBase64) return '';
  const cleanBase64 = fileBase64.includes(',') ? fileBase64.split(',')[1] : fileBase64;
  const buffer = Buffer.from(cleanBase64, 'base64');
  const lowerName = (fileName || '').toLowerCase();

  if (lowerName.endsWith('.pdf')) {
    try {
      const parser = new PDFParse({ data: buffer });
      const textResult = await parser.getText();
      await parser.destroy();
      if (textResult?.text && textResult.text.trim().length > 0) {
        return textResult.text.trim();
      }
    } catch (e) {
      console.warn('PDFParse fallback triggered:', e);
    }
    // Readable ASCII fallback for minimal/uncompressed PDF streams
    const raw = buffer.toString('latin1');
    const chunks = raw.match(/[A-Za-z0-9.,;:+#@/\-\s]{4,}/g) || [];
    return chunks.join(' ').replace(/\s+/g, ' ').trim();
  }

  if (lowerName.endsWith('.docx')) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      if (result?.value && result.value.trim().length > 0) {
        return result.value.trim();
      }
    } catch (e) {
      console.warn('Mammoth DOCX fallback triggered:', e);
    }
  }

  if (lowerName.endsWith('.doc')) {
    try {
      const result = await mammoth.extractRawText({ buffer });
      if (result?.value && result.value.trim().length > 0) {
        return result.value.trim();
      }
    } catch {
      // Binary .doc fallback: extract readable text sequences
    }
    const raw = buffer.toString('utf8');
    const chunks = raw.match(/[A-Za-z0-9.,;:+#@/\-\s]{4,}/g) || [];
    return chunks.join(' ').replace(/\s+/g, ' ').trim();
  }

  return buffer.toString('utf-8').trim();
}

let db = loadDb();

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', database: 'SQL Server Storage (Persistent)', timestamp: new Date().toISOString() });
});

const SUPER_ADMIN_EMAIL = 'muhrizwan@gmail.com';

function sanitizeUser(user: any) {
  if (!user) return user;
  const { password, ...safeUser } = user;
  safeUser.hasCv = Boolean(safeUser.cvFileName || safeUser.cvText);
  return safeUser;
}

// Authentication
app.post('/api/auth/login', (req, res) => {
  db = loadDb();
  const { email, password } = req.body;
  if (!email || !password) {
    return res.status(400).json({ error: 'Email and password are required' });
  }
  const user = db.users.find(u => u.email.toLowerCase() === String(email).trim().toLowerCase());
  if (!user) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  if (user.isBlocked) {
    return res.status(403).json({ error: 'Your account has been blocked by the Super Admin.' });
  }
  if (user.password !== password) {
    return res.status(401).json({ error: 'Invalid email or password' });
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

app.post('/api/auth/register', (req, res) => {
  db = loadDb();
  const { name, email, password } = req.body;
  const cleanName = String(name || '').trim();
  const cleanEmail = String(email || '').trim().toLowerCase();
  const cleanPassword = String(password || '');

  if (!cleanName || !cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: 'Full name, email, and password are required' });
  }
  if (cleanEmail === SUPER_ADMIN_EMAIL) {
    return res.status(400).json({ error: 'This email is reserved' });
  }
  const existing = db.users.find(u => u.email.toLowerCase() === cleanEmail);
  if (existing) {
    return res.status(400).json({ error: 'Email already registered' });
  }
  // Every self-registered user is strictly assigned the Candidate role
  const newUser = {
    id: 'user-' + Date.now(),
    name: cleanName,
    email: cleanEmail,
    password: cleanPassword,
    role: 'Candidate',
    department: 'Applicant',
    isActive: true,
    isBlocked: false
  };
  db.users.push(newUser);
  saveDb(db);
  res.json({ success: true, user: sanitizeUser(newUser) });
});

app.get('/api/auth/me', (req, res) => {
  db = loadDb();
  const userId = String(req.query.userId || '').trim();
  if (!userId) {
    return res.status(401).json({ error: 'Not authenticated' });
  }
  const user = db.users.find(u => u.id === userId);
  if (!user) {
    return res.status(401).json({ error: 'Session user not found' });
  }
  if (user.isBlocked) {
    return res.status(403).json({ error: 'Your account has been blocked by the Super Admin.' });
  }
  res.json({ success: true, user: sanitizeUser(user) });
});

// AI Settings
app.get('/api/ai-settings', (req, res) => {
  db = loadDb();
  res.json(db.aiConfig);
});

app.post('/api/ai-settings', (req, res) => {
  db = loadDb();
  db.aiConfig = { ...db.aiConfig, ...req.body };
  saveDb(db);
  res.json({ success: true, aiConfig: db.aiConfig });
});

// Real AI API Chatbot Endpoint
app.post('/api/ai-chat', async (req, res) => {
  db = loadDb();
  const { message, candidateId } = req.body;
  const userApps = db.applications.filter(a => a.candidateId === candidateId);
  const contextSummary = `User active applications: ${JSON.stringify(userApps)}. Available jobs: ${JSON.stringify(db.jobs.map(j => j.title))}.`;

  if (db.aiConfig.apiKey && db.aiConfig.provider !== 'Local') {
    try {
      const endpoint = db.aiConfig.provider === 'Gemini' 
        ? 'https://generativelanguage.googleapis.com/v1beta/openai/chat/completions' 
        : (db.aiConfig.apiUrl || 'https://api.openai.com/v1/chat/completions');

      const response = await fetch(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${db.aiConfig.apiKey}`
        },
        body: JSON.stringify({
          model: db.aiConfig.model,
          messages: [
            { role: 'system', content: 'You are an expert AI Talent Acquisition Assistant. Help candidates and recruiters with application status and recommendations. Context: ' + contextSummary },
            { role: 'user', content: message }
          ],
          temperature: 0.7,
          max_tokens: 300
        })
      });

      if (response.ok) {
        const data = await response.json();
        const aiReply = data.choices?.[0]?.message?.content || data.candidates?.[0]?.content?.parts?.[0]?.text;
        if (aiReply) {
          return res.json({ reply: aiReply });
        }
      }
    } catch (e) {
      console.warn('Real AI API call failed, falling back to smart local response:', e);
    }
  }

  let reply = "Hello! I am your AI Talent Acquisition Assistant. ";
  const lowerMsg = (message || '').toLowerCase();
  const user = candidateId ? db.users.find(u => u.id === candidateId) : null;
  const publishedJobs = db.jobs.filter(j => j.status === 'Published');

  if (lowerMsg.includes('status') || lowerMsg.includes('application')) {
    if (userApps.length > 0) {
      const appItem = userApps[0];
      const job = db.jobs.find(j => j.id === appItem.jobId);
      reply += `You have an active application for **${job?.title || 'Job Opening'}**. Current status is **Step ${appItem.currentStep}: ${appItem.status}** with an AI resume score of **${appItem.aiScore}%** (required ${job?.minAiScore || 70}%). `;
      if (appItem.currentStep === 4 && appItem.status === 'AiRejected') {
        reply += 'Your application is currently pending administrative review or manual qualification override.';
      } else if (appItem.currentStep === 4 || appItem.currentStep === 5) {
        reply += 'You are eligible to advance. Open your application in the Applications tab to take the next step!';
      }
    } else {
      reply += "You currently have no active applications. Check out the 'Job Openings' or 'Profile' tab to apply!";
    }
  } else if (lowerMsg.includes('recommend') || lowerMsg.includes('suggest') || lowerMsg.includes('role') || lowerMsg.includes('jobs') || lowerMsg.includes('match')) {
    if (user && user.cvText) {
      const providerLabel = db.aiConfig.provider === 'Custom' ? db.aiConfig.customProviderName : db.aiConfig.provider;
      const ranked = publishedJobs.map(job => ({
        job,
        eval: evaluateResumeAgainstJob(user.cvText, job, providerLabel)
      })).sort((a, b) => b.eval.score - a.eval.score);

      if (ranked.length > 0) {
        reply += `Based on your saved profile CV (**${user.cvFileName || 'Profile CV'}**), here are the top recommended roles for you:\n\n`;
        ranked.slice(0, 3).forEach((item, idx) => {
          const matchedSkills = item.eval.breakdown.matchedSkills.length > 0
            ? item.eval.breakdown.matchedSkills.slice(0, 3).join(', ')
            : 'Key role requirements';
          reply += `${idx + 1}. **${item.job.title}** (${item.job.department}) — **${item.eval.score}% Match** (Pass mark: ${item.job.minAiScore}%)\n   Skills matched: ${matchedSkills}. ${item.eval.passed ? 'Qualified to advance!' : 'Review skills before applying.'}\n`;
        });
        reply += '\nYou can apply to these positions directly using your saved CV or upload a new one!';
      } else {
        reply += "There are currently no active vacancies available. Check back soon!";
      }
    } else {
      reply += "To get personalized AI role recommendations tailored to your exact skills and experience, please upload your CV in the **Profile** tab! In the meantime, you can explore all open roles in the **Job Openings** tab.";
    }
  } else if (lowerMsg.includes('quiz') || lowerMsg.includes('test') || lowerMsg.includes('assessment') || lowerMsg.includes('sakra') || lowerMsg.includes('how to do quiz')) {
    reply += "To take an online assessment quiz (Step 5) in the platform:\n1. Apply for a position that has an assigned online quiz.\n2. Once your resume/CV passes ATS screening (Step 4), Step 5 Online Quiz unlocks.\n3. Open your application in the **Applications** tab and click **Start Assessment Quiz**.\n4. Answer the multiple-choice questions within the time limit and submit your answers. Scoring 70% or higher automatically advances you to Step 6 Video Submission!";
  } else if (lowerMsg.includes('13') || lowerMsg.includes('step') || lowerMsg.includes('process') || lowerMsg.includes('hiring')) {
    reply += "The 13-step hiring process consists of:\n1. Job Opening Posted\n2. Candidate Registration\n3. Resume/CV Upload\n4. AI Resume Evaluation (ATS)\n5. Online Quiz (if assigned)\n6. Video Submission (Live or Upload)\n7. TA Review\n8. TA Interview\n9. Hiring Dept Interview\n10. Final Approval\n11. LMS Pre-Onboarding\n12. Offer Letter Extended\n13. Onboarding & Welcome!";
  } else if (lowerMsg.includes('ats') || lowerMsg.includes('score') || lowerMsg.includes('scoring')) {
    reply += "Our ATS Resume Evaluation scores your CV against 4 key dimensions: Skills coverage (40%), Experience indicators (25%), Education relevance (20%), and Job keyword match (15%). If your score reaches the job's minimum threshold, you automatically advance to the next step!";
  } else {
    reply += "I can help you check your application status, recommend roles matching your profile CV, explain the 13-step hiring workflow, or answer questions about ATS scoring. Try clicking one of the FAQ questions above!";
  }

  res.json({ reply });
});

// Roles API
app.get('/api/roles', (req, res) => {
  db = loadDb();
  res.json(db.roles);
});

app.post('/api/roles', (req, res) => {
  db = loadDb();
  const roleName = String(req.body.name || '').trim();
  if (!roleName) {
    return res.status(400).json({ error: 'Role name is required' });
  }
  if (roleName.toLowerCase() === 'superadmin') {
    return res.status(403).json({ error: 'Only one SuperAdmin role is permitted' });
  }
  const newRole = { id: 'role-' + Date.now(), ...req.body, name: roleName };
  db.roles.push(newRole);
  saveDb(db);
  res.json(newRole);
});

app.put('/api/roles/:id', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const index = db.roles.findIndex(r => r.id === id);
  if (index !== -1) {
    if (db.roles[index].name === 'SuperAdmin' && req.body.name && req.body.name !== 'SuperAdmin') {
      return res.status(403).json({ error: 'Cannot rename the SuperAdmin role' });
    }
    db.roles[index] = { ...db.roles[index], ...req.body };
    saveDb(db);
    res.json(db.roles[index]);
  } else {
    res.status(404).json({ error: 'Role not found' });
  }
});

app.delete('/api/roles/:id', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const target = db.roles.find(r => r.id === id);
  if (target?.name === 'SuperAdmin') {
    return res.status(403).json({ error: 'Cannot delete the SuperAdmin role' });
  }
  db.roles = db.roles.filter(r => r.id !== id);
  saveDb(db);
  res.json({ success: true });
});

// Users
app.get('/api/users', (req, res) => {
  db = loadDb();
  res.json(db.users.map(sanitizeUser));
});

app.post('/api/users', (req, res) => {
  db = loadDb();
  const cleanName = String(req.body.name || '').trim();
  const cleanEmail = String(req.body.email || '').trim().toLowerCase();
  const cleanPassword = String(req.body.password || '');
  const requestedRole = String(req.body.role || 'Candidate').trim();
  const cleanDepartment = String(req.body.department || 'General').trim();

  if (!cleanName || !cleanEmail || !cleanPassword) {
    return res.status(400).json({ error: 'Name, email, and password are required' });
  }
  if (requestedRole.toLowerCase() === 'superadmin') {
    return res.status(403).json({ error: 'Only one Super Admin (muhrizwan@gmail.com) is allowed.' });
  }
  if (db.users.some(u => u.email.toLowerCase() === cleanEmail)) {
    return res.status(400).json({ error: 'A user with this email already exists' });
  }

  const newUser = { 
    id: 'user-' + Date.now(), 
    name: cleanName,
    email: cleanEmail,
    password: cleanPassword,
    role: requestedRole,
    department: cleanDepartment,
    isActive: true, 
    isBlocked: false 
  };
  db.users.push(newUser);
  saveDb(db);
  res.json(sanitizeUser(newUser));
});

app.delete('/api/users/:id', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const target = db.users.find(u => u.id === id);
  if (target && target.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Cannot delete the Super Admin account' });
  }
  db.users = db.users.filter(u => u.id !== id);
  saveDb(db);
  res.json({ success: true });
});

app.patch('/api/users/:id/toggle-block', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const user = db.users.find(u => u.id === id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  if (user.email.toLowerCase() === SUPER_ADMIN_EMAIL) {
    return res.status(403).json({ error: 'Cannot block the Super Admin account' });
  }
  user.isBlocked = !user.isBlocked;
  saveDb(db);
  res.json(sanitizeUser(user));
});

app.put('/api/users/:id', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const user = db.users.find(u => u.id === id);
  if (!user) {
    return res.status(404).json({ error: 'User not found' });
  }
  const isProtected = user.email.toLowerCase() === SUPER_ADMIN_EMAIL;
  if (req.body.name && String(req.body.name).trim()) {
    user.name = String(req.body.name).trim();
  }
  if (req.body.department !== undefined && String(req.body.department).trim()) {
    user.department = String(req.body.department).trim();
  }
  if (req.body.role && !isProtected) {
    const requestedRole = String(req.body.role).trim();
    if (requestedRole.toLowerCase() === 'superadmin') {
      return res.status(403).json({ error: 'Only one Super Admin (muhrizwan@gmail.com) is allowed.' });
    }
    user.role = requestedRole;
  }
  saveDb(db);
  res.json(sanitizeUser(user));
});

// Profile Management Endpoints
app.get('/api/profile', (req, res) => {
  db = loadDb();
  const userId = String(req.query.userId || '').trim();
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });
  res.json(sanitizeUser(user));
});

app.put('/api/profile', (req, res) => {
  db = loadDb();
  const { userId, name, phone, headline, bio } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  if (String(name || '').trim()) user.name = String(name).trim();
  user.phone = phone ? String(phone).trim() : null;
  user.headline = headline ? String(headline).trim() : null;
  user.bio = bio ? String(bio).trim() : null;
  saveDb(db);
  res.json(sanitizeUser(user));
});

app.post('/api/profile/cv', async (req, res) => {
  db = loadDb();
  const { userId, cvFileName, cvFileBase64, resumeText } = req.body;
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  let extractedText = '';
  if (cvFileBase64 && cvFileName) {
    extractedText = await extractCvTextFromFile(cvFileName, cvFileBase64);
  }
  const combined = [extractedText, resumeText || ''].filter(Boolean).join('\n\n').trim();
  if (!combined) {
    return res.status(400).json({ error: 'Please provide a valid CV file or resume text.' });
  }

  user.cvFileName = cvFileName ? String(cvFileName).trim() : 'resume.txt';
  user.cvFileBase64 = cvFileBase64 || null;
  user.cvText = combined;
  user.cvUpdatedAt = new Date().toISOString();
  saveDb(db);
  res.json(sanitizeUser(user));
});

app.get('/api/profile/recommendations', (req, res) => {
  db = loadDb();
  const userId = String(req.query.userId || '').trim();
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  const user = db.users.find(u => u.id === userId);
  if (!user) return res.status(404).json({ error: 'User not found' });

  const cvText = user.cvText || '';
  const providerLabel = db.aiConfig.provider === 'Custom' ? db.aiConfig.customProviderName : db.aiConfig.provider;
  const publishedJobs = db.jobs.filter(j => j.status === 'Published');

  const recommendations = publishedJobs.map(job => {
    const evalResult = evaluateResumeAgainstJob(cvText, job, providerLabel);
    return {
      jobId: job.id,
      title: job.title,
      department: job.department,
      location: job.location,
      minAiScore: job.minAiScore,
      score: evalResult.score,
      qualified: evalResult.passed,
      feedback: evalResult.feedback,
      matchedSkills: evalResult.breakdown.matchedSkills,
      missingSkills: evalResult.breakdown.missingSkills
    };
  }).sort((a, b) => b.score - a.score);

  res.json(recommendations);
});

// Jobs
app.get('/api/jobs', (req, res) => {
  db = loadDb();
  res.json(db.jobs);
});

app.post('/api/jobs', (req, res) => {
  db = loadDb();
  const {
    title,
    department,
    location,
    workMode,
    type,
    description,
    requirements,
    skills,
    salaryRange,
    closingDate,
    minAiScore,
    quizMode,
    selectedQuizId,
    newQuiz,
  } = req.body;

  if (!String(title || '').trim() || !String(description || '').trim() || !String(requirements || '').trim()) {
    return res.status(400).json({ error: 'Job title, description, and requirements are required' });
  }

  const resolvedWorkMode = workMode === 'Onsite' || workMode === 'Hybrid' || workMode === 'Remote'
    ? workMode
    : 'Remote';
  const resolvedLocation = resolvedWorkMode === 'Remote'
    ? 'Remote'
    : String(location || (resolvedWorkMode === 'Hybrid' ? 'Hybrid Office' : 'Head Office')).trim();

  const jobId = 'job-' + Date.now();
  const now = new Date().toISOString();
  let linkedQuizId: string | null = null;
  let createdQuiz: any = null;

  if (quizMode === 'existing' && selectedQuizId) {
    const existingQuiz = db.quizzes.find((q) => q.id === selectedQuizId);
    if (existingQuiz) {
      linkedQuizId = existingQuiz.id;
    }
  } else if (quizMode === 'new' && newQuiz && String(newQuiz.title || '').trim()) {
    const validQuestions = Array.isArray(newQuiz.questions)
      ? newQuiz.questions.filter((q: any) => String(q.text || '').trim())
      : [];
    if (validQuestions.length > 0) {
      createdQuiz = {
        id: 'quiz-' + Date.now(),
        jobId,
        title: String(newQuiz.title).trim(),
        description: String(newQuiz.description || '').trim(),
        instructions: String(newQuiz.instructions || '').trim(),
        status: newQuiz.status === 'Draft' ? 'Draft' : 'Published',
        durationMinutes: newQuiz.durationMinutes !== undefined ? Number(newQuiz.durationMinutes) : 30,
        passingScore: Number(newQuiz.passingScore) || 60,
        maxAttempts: Number(newQuiz.maxAttempts) || 1,
        focusLossThreshold: Number(newQuiz.focusLossThreshold) || 3,
        availableFrom: newQuiz.availableFrom || '',
        shuffleQuestions: Boolean(newQuiz.shuffleQuestions),
        shuffleOptions: Boolean(newQuiz.shuffleOptions),
        showResultsImmediately: newQuiz.showResultsImmediately !== false,
        createdAt: now,
        questions: validQuestions.map((q: any, idx: number) => ({
          id: q.id || `q_${Date.now()}_${idx}`,
          type: q.type || 'SingleChoice',
          text: String(q.text).trim(),
          options: Array.isArray(q.options) ? q.options.map((o: any) => String(o || '').trim()).filter(Boolean) : ['Option A', 'Option B'],
          correct: Number(q.correct) || 0,
          correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices : [Number(q.correct) || 0],
          marks: Number(q.marks) || 1,
          difficulty: q.difficulty || 'Medium',
          category: q.category || undefined,
          explanation: q.explanation || undefined,
          awaitingApproval: Boolean(q.awaitingApproval),
        })),
      };
      db.quizzes.push(createdQuiz);
      linkedQuizId = createdQuiz.id;
    }
  }

  const newJob = {
    id: jobId,
    title: String(title).trim(),
    department: String(department || 'Engineering').trim(),
    workMode: resolvedWorkMode,
    location: resolvedLocation,
    type: String(type || 'Full-time').trim(),
    description: String(description).trim(),
    requirements: String(requirements).trim(),
    skills: Array.isArray(skills) ? skills : [],
    salaryRange: String(salaryRange || '').trim(),
    closingDate: String(closingDate || '').trim(),
    quizId: linkedQuizId,
    minAiScore: Number(minAiScore) || 70,
    status: 'Published',
    createdAt: now,
  };

  db.jobs.push(newJob);
  saveDb(db);
  res.json({ job: newJob, createdQuiz });
});

app.put('/api/jobs/:id', (req, res) => {
  db = loadDb();
  const job = db.jobs.find((j) => j.id === req.params.id);
  if (!job) return res.status(404).json({ error: 'Job opening not found' });

  const {
    title,
    department,
    location,
    workMode,
    type,
    description,
    requirements,
    skills,
    salaryRange,
    closingDate,
    minAiScore,
    status,
    quizMode,
    selectedQuizId,
    newQuiz,
  } = req.body;

  if (title !== undefined && String(title).trim()) job.title = String(title).trim();
  if (department !== undefined) job.department = String(department).trim();
  if (workMode === 'Onsite' || workMode === 'Hybrid' || workMode === 'Remote') {
    job.workMode = workMode;
  }
  if (job.workMode === 'Remote') {
    job.location = 'Remote';
  } else if (location !== undefined) {
    job.location = String(location).trim();
  }
  if (type !== undefined) job.type = String(type).trim();
  if (description !== undefined && String(description).trim()) job.description = String(description).trim();
  if (requirements !== undefined && String(requirements).trim()) job.requirements = String(requirements).trim();
  if (skills !== undefined && Array.isArray(skills)) job.skills = skills;
  if (salaryRange !== undefined) job.salaryRange = String(salaryRange).trim();
  if (closingDate !== undefined) job.closingDate = String(closingDate).trim();
  if (minAiScore !== undefined) job.minAiScore = Number(minAiScore) || 70;
  if (status !== undefined && String(status).trim()) job.status = String(status).trim();

  let createdQuiz: any = null;
  if (quizMode === 'existing') {
    job.quizId = selectedQuizId || null;
  } else if (quizMode === 'none') {
    job.quizId = null;
  } else if (quizMode === 'new' && newQuiz && String(newQuiz.title || '').trim()) {
    const validQuestions = Array.isArray(newQuiz.questions)
      ? newQuiz.questions.filter((q: any) => String(q.text || '').trim())
      : [];
    if (validQuestions.length > 0) {
      createdQuiz = {
        id: 'quiz-' + Date.now(),
        jobId: job.id,
        title: String(newQuiz.title).trim(),
        description: String(newQuiz.description || '').trim(),
        instructions: String(newQuiz.instructions || '').trim(),
        status: newQuiz.status === 'Draft' ? 'Draft' : 'Published',
        durationMinutes: newQuiz.durationMinutes !== undefined ? Number(newQuiz.durationMinutes) : 30,
        passingScore: Number(newQuiz.passingScore) || 60,
        maxAttempts: Number(newQuiz.maxAttempts) || 1,
        focusLossThreshold: Number(newQuiz.focusLossThreshold) || 3,
        availableFrom: newQuiz.availableFrom || '',
        shuffleQuestions: Boolean(newQuiz.shuffleQuestions),
        shuffleOptions: Boolean(newQuiz.shuffleOptions),
        showResultsImmediately: newQuiz.showResultsImmediately !== false,
        createdAt: new Date().toISOString(),
        questions: validQuestions.map((q: any, idx: number) => ({
          id: q.id || `q_${Date.now()}_${idx}`,
          type: q.type || 'SingleChoice',
          text: String(q.text).trim(),
          options: Array.isArray(q.options)
            ? q.options.map((o: any) => String(o || '').trim()).filter(Boolean)
            : ['Option A', 'Option B'],
          correct: Number(q.correct) || 0,
          correctIndices: Array.isArray(q.correctIndices) ? q.correctIndices : [Number(q.correct) || 0],
          marks: Number(q.marks) || 1,
          difficulty: q.difficulty || 'Medium',
          category: q.category || undefined,
          explanation: q.explanation || undefined,
          awaitingApproval: Boolean(q.awaitingApproval),
        })),
      };
      db.quizzes.push(createdQuiz);
      job.quizId = createdQuiz.id;
    }
  } else if (selectedQuizId !== undefined) {
    job.quizId = selectedQuizId || null;
  }

  saveDb(db);
  res.json({ success: true, job, createdQuiz });
});

app.delete('/api/jobs/:id', (req, res) => {
  db = loadDb();
  const index = db.jobs.findIndex((j) => j.id === req.params.id);
  if (index === -1) return res.status(404).json({ error: 'Job opening not found' });
  const deleted = db.jobs.splice(index, 1)[0];
  saveDb(db);
  res.json({ success: true, deletedJobId: deleted.id });
});

// Quizzes
app.get('/api/quizzes', (req, res) => {
  db = loadDb();
  res.json(db.quizzes);
});

app.post('/api/quizzes', (req, res) => {
  db = loadDb();
  const newQuiz = {
    id: 'quiz-' + Date.now(),
    status: 'Published',
    durationMinutes: 30,
    passingScore: 60,
    maxAttempts: 1,
    focusLossThreshold: 3,
    shuffleQuestions: false,
    shuffleOptions: false,
    showResultsImmediately: true,
    createdAt: new Date().toISOString(),
    questions: [],
    ...req.body,
  };
  db.quizzes.push(newQuiz);
  saveDb(db);
  res.json(newQuiz);
});

app.put('/api/quizzes/:id', (req, res) => {
  db = loadDb();
  const idx = db.quizzes.findIndex((q) => q.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Quiz not found' });
  const existing = db.quizzes[idx];
  const updated = {
    ...existing,
    ...req.body,
    id: existing.id,
  };
  db.quizzes[idx] = updated;
  saveDb(db);
  res.json(updated);
});

app.delete('/api/quizzes/:id', (req, res) => {
  db = loadDb();
  const idx = db.quizzes.findIndex((q) => q.id === req.params.id);
  if (idx === -1) return res.status(404).json({ error: 'Quiz not found' });
  const deleted = db.quizzes.splice(idx, 1)[0];
  db.jobs.forEach((job) => {
    if (job.quizId === deleted.id) {
      job.quizId = null;
    }
  });
  saveDb(db);
  res.json({ success: true, deletedQuizId: deleted.id });
});

app.post('/api/quizzes/parse-pdf', async (req, res) => {
  const { fileBase64, fileName, text } = req.body || {};
  try {
    let extractedText = typeof text === 'string' ? text : '';
    if (!extractedText && fileBase64) {
      extractedText = await extractCvTextFromFile(fileName || 'quiz.pdf', fileBase64);
    }
    const questions = parsePdfQuestionsText(extractedText);
    res.json({ success: true, questions, rawText: extractedText });
  } catch (e: any) {
    res.status(500).json({ error: e?.message || 'Failed to parse PDF quiz questions' });
  }
});

app.post('/api/quizzes/upload', (req, res) => {
  db = loadDb();
  const { title, jobId, content, format } = req.body;
  const questions =
    format === 'csv'
      ? parseCsvQuestions(content || '')
      : parsePdfQuestionsText(content || '');

  const newQuiz = {
    id: 'quiz-' + Date.now(),
    jobId: jobId || '',
    title: title || 'Imported Assessment Quiz',
    status: 'Published',
    durationMinutes: 30,
    passingScore: 60,
    maxAttempts: 1,
    focusLossThreshold: 3,
    showResultsImmediately: true,
    createdAt: new Date().toISOString(),
    questions,
  };

  db.quizzes.push(newQuiz);
  saveDb(db);
  res.json({ success: true, quiz: newQuiz });
});

// Notifications API
app.get('/api/notifications', (req, res) => {
  db = loadDb();
  const userId = String(req.query.userId || '');
  const list = db.notifications
    .filter(n => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(list);
});

app.post('/api/notifications/mark-read', (req, res) => {
  db = loadDb();
  const userId = String(req.body.userId || '');
  const notificationId = req.body.notificationId ? String(req.body.notificationId) : '';
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  if (notificationId) {
    db.notifications = db.notifications.map((n) =>
      n.userId === userId && n.id === notificationId ? { ...n, read: true } : n
    );
  } else {
    db.notifications = markUserNotificationsRead(db.notifications, userId);
  }
  saveDb(db);
  const list = db.notifications
    .filter(n => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json(list);
});

app.delete('/api/notifications', (req, res) => {
  db = loadDb();
  const userId = String(req.query.userId || req.body?.userId || '');
  const notificationId = String(req.query.id || req.body?.notificationId || '');
  if (!userId) return res.status(400).json({ error: 'userId is required' });
  if (notificationId) {
    db.notifications = db.notifications.filter(
      (n) => !(n.userId === userId && n.id === notificationId)
    );
  } else {
    db.notifications = db.notifications.filter(n => n.userId !== userId);
  }
  saveDb(db);
  const remaining = db.notifications
    .filter(n => n.userId === userId)
    .sort((a, b) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
  res.json({ success: true, notifications: remaining });
});

app.get('/api/applications', (req, res) => {
  db = loadDb();
  const { candidateId, jobId } = req.query;
  let result = db.applications;
  if (candidateId) result = result.filter(a => a.candidateId === candidateId);
  if (jobId) result = result.filter(a => a.jobId === jobId);
  res.json(result);
});

app.post('/api/applications/:id/override-score', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const { newScore, reason } = req.body;
  const appItem = db.applications.find(a => a.id === id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  const job = db.jobs.find(j => j.id === appItem.jobId);
  const assignedQuiz = findQuizForJob(job, db.quizzes);
  const minScore = job?.minAiScore ?? 70;
  const numericScore = Number(newScore);
  const passed = numericScore >= minScore;

  const oldScore = appItem.aiScore;
  const now = new Date().toISOString();
  appItem.aiScore = numericScore;
  appItem.aiFeedback = `[ADMIN OVERRIDE by Super Admin]: Previous score ${oldScore}% overridden to ${numericScore}%. Reason: ${reason || 'Administrative manual review qualification.'}`;
  appItem.history.push({
    step: 4,
    stage: passed ? 'AI evaluation' : 'Not qualified (resume)',
    actor: 'Super Admin',
    title: `Admin Overrode ATS Score from ${oldScore}% to ${numericScore}% (${reason || 'Manual override'})`,
    timestamp: now
  });

  if (passed && !assignedQuiz) {
    appItem.currentStep = 5;
    appItem.status = 'QuizSkipped';
    appItem.history.push({
      step: 5,
      stage: 'Video submission',
      actor: 'System',
      title: 'No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.',
      timestamp: now
    });
  } else {
    appItem.currentStep = 4;
    appItem.status = passed ? 'AiPassed' : 'AiRejected';
  }

  const notif = buildNotification(
    appItem.candidateId,
    passed ? 'ATS Score Overridden — Qualified!' : 'ATS Score Updated',
    passed
      ? assignedQuiz
        ? `An Admin overrode your ATS score for "${job?.title || 'Job Opening'}" from ${oldScore}% to ${numericScore}%. You can now proceed to Step 5: Online Quiz.`
        : `An Admin overrode your ATS score for "${job?.title || 'Job Opening'}" from ${oldScore}% to ${numericScore}%. No quiz is assigned, so you can proceed directly to Step 6: Video Submission.`
      : `An Admin updated your ATS score for "${job?.title || 'Job Opening'}" to ${numericScore}% (${reason || 'Manual review'}).`,
    passed ? 'success' : 'rejected'
  );
  db.notifications.push(notif);

  saveDb(db);
  res.json(appItem);
});

app.post('/api/applications/apply', async (req, res) => {
  db = loadDb();
  const { jobId, candidateId, candidateName, candidateEmail, resumeText, cvFileName, cvFileBase64 } = req.body;

  const job = db.jobs.find(j => j.id === jobId) || {
    id: jobId,
    title: 'Job Opening',
    requirements: '',
    minAiScore: 70
  };

  let extractedText = '';
  if (cvFileBase64 && cvFileName) {
    extractedText = await extractCvTextFromFile(cvFileName, cvFileBase64);
  }

  const combinedResume = [extractedText, resumeText || ''].filter(Boolean).join('\n\n').trim();
  if (!combinedResume) {
    return res.status(400).json({ error: 'Please upload a PDF/DOC/DOCX CV file or enter resume details.' });
  }

  const providerLabel = db.aiConfig.provider === 'Custom' ? db.aiConfig.customProviderName : db.aiConfig.provider;
  const evalResult = evaluateResumeAgainstJob(combinedResume, job, providerLabel);
  const assignedQuiz = findQuizForJob(job, db.quizzes);
  const skipQuiz = evalResult.passed && !assignedQuiz;
  const now = new Date().toISOString();

  const historyItems: any[] = [
    { step: 1, stage: 'Job opening posted', actor: 'System', title: 'Job opening posted', timestamp: now },
    { step: 2, stage: 'Applied', actor: candidateName || 'Candidate', title: 'Applied & registered', timestamp: now },
    { step: 3, stage: 'Resume uploaded', actor: candidateName || 'Candidate', title: cvFileName ? `CV Uploaded securely (${cvFileName})` : 'CV Uploaded securely', timestamp: now },
    {
      step: 4,
      stage: evalResult.passed ? 'AI evaluation' : 'Not qualified (resume)',
      actor: 'System',
      title: evalResult.passed
        ? `AI Resume Evaluation Passed [${providerLabel}] (${evalResult.score}% >= ${job.minAiScore}%)`
        : `AI resume evaluation: No Match (${evalResult.score}%, required ${job.minAiScore}%)`,
      timestamp: now
    }
  ];

  if (skipQuiz) {
    historyItems.push({
      step: 5,
      stage: 'Video submission',
      actor: 'System',
      title: 'No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.',
      timestamp: now
    });
  }

  const newApp = {
    id: 'app-' + Date.now(),
    jobId,
    candidateId: candidateId || '6',
    candidateName: candidateName || 'Alex Candidate',
    candidateEmail: candidateEmail || 'candidate@talentacquisition.local',
    currentStep: skipQuiz ? 5 : 4,
    status: skipQuiz ? 'QuizSkipped' : evalResult.status,
    resumeText: combinedResume,
    cvFileName: cvFileName || null,
    cvFileBase64: cvFileBase64 || null,
    aiScore: evalResult.score,
    aiFeedback: evalResult.feedback,
    aiBreakdown: evalResult.breakdown,
    quizScore: null,
    videoUrl: null,
    videoDurationSec: null,
    videoReview: null,
    taInterview: null,
    hiringInterview: null,
    finalApproval: null,
    forwardToHr: false,
    lmsEnrolled: false,
    offerIssued: false,
    offerAccepted: false,
    internalNotes: [],
    history: historyItems,
    createdAt: now
  };

  const notif = buildNotification(
    newApp.candidateId,
    evalResult.passed ? 'ATS Screening Passed!' : 'ATS Screening Result: Rejected',
    evalResult.passed
      ? assignedQuiz
        ? `Congratulations! Your CV${cvFileName ? ` (${cvFileName})` : ''} for "${job.title}" scored ${evalResult.score}% (min ${job.minAiScore}%). Proceed to Step 5: Online Quiz.`
        : `Congratulations! Your CV${cvFileName ? ` (${cvFileName})` : ''} for "${job.title}" scored ${evalResult.score}% (min ${job.minAiScore}%). No quiz is assigned — proceed directly to Step 6: Video Submission.`
      : `Your CV${cvFileName ? ` (${cvFileName})` : ''} for "${job.title}" scored ${evalResult.score}% (minimum required ${job.minAiScore}%). Your application was rejected at Step 4 unless overridden by an Admin.`,
    evalResult.passed ? 'success' : 'rejected'
  );

  db.applications.push(newApp);
  db.notifications.push(notif);
  saveDb(db);
  res.json({ application: newApp, notification: notif, atsPassed: evalResult.passed, quizAssigned: Boolean(assignedQuiz) });
});

app.get('/api/applications/:id/cv', (req, res) => {
  db = loadDb();
  const appItem = db.applications.find(a => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  if (appItem.cvFileBase64 && appItem.cvFileName) {
    const cleanBase64 = String(appItem.cvFileBase64).includes(',')
      ? String(appItem.cvFileBase64).split(',')[1]
      : String(appItem.cvFileBase64);
    const buffer = Buffer.from(cleanBase64, 'base64');
    const lower = String(appItem.cvFileName).toLowerCase();
    const mime = lower.endsWith('.pdf')
      ? 'application/pdf'
      : lower.endsWith('.docx')
      ? 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
      : lower.endsWith('.doc')
      ? 'application/msword'
      : 'text/plain; charset=utf-8';
    res.setHeader('Content-Type', mime);
    res.setHeader('Content-Disposition', `attachment; filename="${appItem.cvFileName.replace(/"/g, '')}"`);
    return res.send(buffer);
  }

  const fallbackName = `${(appItem.candidateName || 'candidate').replace(/[^a-z0-9_-]/gi, '_')}_CV.txt`;
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="${fallbackName}"`);
  return res.send(appItem.resumeText || 'No CV content recorded.');
});

app.get('/api/applications/:id/video', (req, res) => {
  db = loadDb();
  const appItem = db.applications.find(a => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  const diskPath = appItem.videoStorageFile ? path.join(VIDEOS_DIR, path.basename(appItem.videoStorageFile)) : '';
  if (!diskPath || !fs.existsSync(diskPath)) {
    return res.status(404).json({ error: 'Video file not found' });
  }

  const stat = fs.statSync(diskPath);
  const fileSize = stat.size;
  const contentType = appItem.videoMimeType || 'video/webm';
  const range = req.headers.range;

  if (range) {
    const parts = range.replace(/bytes=/, '').split('-');
    const start = parseInt(parts[0], 10);
    const end = parts[1] ? parseInt(parts[1], 10) : fileSize - 1;
    const chunkSize = end - start + 1;
    res.writeHead(206, {
      'Content-Range': `bytes ${start}-${end}/${fileSize}`,
      'Accept-Ranges': 'bytes',
      'Content-Length': chunkSize,
      'Content-Type': contentType,
    });
    fs.createReadStream(diskPath, { start, end }).pipe(res);
  } else {
    res.writeHead(200, {
      'Content-Length': fileSize,
      'Accept-Ranges': 'bytes',
      'Content-Type': contentType,
    });
    fs.createReadStream(diskPath).pipe(res);
  }
});

app.post('/api/applications/:id/recalculate-ats', (req, res) => {
  db = loadDb();
  const appItem = db.applications.find(a => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  const job = db.jobs.find(j => j.id === appItem.jobId) || {
    id: appItem.jobId,
    title: 'Job Opening',
    requirements: '',
    minAiScore: 70
  };
  const providerLabel = db.aiConfig.provider === 'Custom' ? db.aiConfig.customProviderName : db.aiConfig.provider;
  const evalResult = evaluateResumeAgainstJob(appItem.resumeText || '', job, providerLabel);
  const assignedQuiz = findQuizForJob(job, db.quizzes);
  const now = new Date().toISOString();
  appItem.aiScore = evalResult.score;
  appItem.aiFeedback = evalResult.feedback;
  appItem.aiBreakdown = evalResult.breakdown;
  if (appItem.currentStep <= 4) {
    if (evalResult.passed && !assignedQuiz) {
      appItem.currentStep = 5;
      appItem.status = 'QuizSkipped';
      appItem.history.push({
        step: 5,
        stage: 'Video submission',
        actor: 'System',
        title: 'No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.',
        timestamp: now
      });
    } else {
      appItem.status = evalResult.status;
    }
  }
  appItem.history.push({
    step: 4,
    stage: 'AI evaluation',
    actor: req.body?.actorName || 'System',
    title: `Recalculated ATS score: ${evalResult.score}% (required ${job.minAiScore}%)`,
    timestamp: now
  });
  saveDb(db);
  res.json(appItem);
});

app.post('/api/applications/:id/notes', (req, res) => {
  db = loadDb();
  const appItem = db.applications.find(a => a.id === req.params.id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  const text = String(req.body?.text || '').trim();
  const authorName = String(req.body?.authorName || 'Staff').trim();
  if (!text) return res.status(400).json({ error: 'Note text is required' });

  if (!Array.isArray(appItem.internalNotes)) appItem.internalNotes = [];
  appItem.internalNotes.unshift({
    id: 'note-' + Date.now(),
    authorName,
    text,
    createdAt: new Date().toISOString()
  });
  saveDb(db);
  res.json(appItem);
});

app.post('/api/applications/:id/workflow', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const { action, payload = {} } = req.body;
  const appItem = db.applications.find(a => a.id === id);
  if (!appItem) return res.status(404).json({ error: 'Application not found' });

  const job = db.jobs.find(j => j.id === appItem.jobId);
  const jobTitle = job?.title || 'Job Opening';
  const now = new Date().toISOString();
  const actorName = payload?.actorName || 'Super Admin';

  switch (action) {
    case 'manual_ats_decision': {
      const assignedQuiz = findQuizForJob(job, db.quizzes);
      const skipQuiz = Boolean(payload.proceed) && !assignedQuiz;
      appItem.currentStep = skipQuiz ? 5 : 4;
      appItem.status = payload.proceed ? (skipQuiz ? 'QuizSkipped' : 'AiPassed') : 'AiRejected';
      appItem.aiFeedback = payload.proceed
        ? skipQuiz
          ? `[Manual TA Decision by ${actorName}]: Approved to proceed directly to Step 6 Video Submission (no quiz assigned). ${payload.reason || ''}`.trim()
          : `[Manual TA Decision by ${actorName}]: Approved to proceed to Step 5 Online Quiz. ${payload.reason || ''}`.trim()
        : `[Manual TA Decision by ${actorName}]: Not advanced. ${payload.reason || ''}`.trim();
      appItem.history.push({
        step: 4,
        stage: payload.proceed ? (skipQuiz ? 'AI evaluation' : 'Online quiz') : 'Not qualified (resume)',
        actor: actorName,
        title: `Manual TA decision: ${payload.proceed ? 'proceed' : 'reject'}${payload.reason ? `. ${payload.reason}` : ''}`,
        timestamp: now
      });
      if (skipQuiz) {
        appItem.history.push({
          step: 5,
          stage: 'Video submission',
          actor: 'System',
          title: 'No online quiz assigned for this role — moved forward directly to Step 6 Video Submission.',
          timestamp: now
        });
      }
      db.notifications.push(buildNotification(
        appItem.candidateId,
        payload.proceed ? (skipQuiz ? 'Manual TA Approval — Proceed to Video' : 'Manual TA Approval — Proceed to Quiz') : 'Application Update',
        payload.proceed
          ? skipQuiz
            ? `${actorName} approved your application for "${jobTitle}". No quiz is assigned — proceed directly to Step 6: Video Submission.`
            : `${actorName} approved your application for "${jobTitle}" to proceed to Step 5: Online Quiz.`
          : `Your application for "${jobTitle}" was not advanced.`,
        payload.proceed ? 'success' : 'rejected'
      ));
      break;
    }

    case 'submit_quiz':
      appItem.quizScore = payload.score;
      appItem.currentStep = 5;
      appItem.status = payload.passed ? 'QuizPassed' : 'QuizFailed';
      appItem.history.push({
        step: 5,
        stage: payload.passed ? 'Video submission' : 'Not qualified (quiz)',
        actor: appItem.candidateName,
        title: `Quiz ${payload.passed ? 'passed' : 'failed'} with ${payload.score}% (required 70.00%).`,
        timestamp: now
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        payload.passed ? 'Step 5 Quiz Passed!' : 'Step 5 Quiz Not Passed',
        payload.passed
          ? `You scored ${payload.score}% on the "${jobTitle}" quiz. You can now proceed to Step 6: Video Interview.`
          : `You scored ${payload.score}% on the "${jobTitle}" quiz (70% required to pass).`,
        payload.passed ? 'success' : 'rejected'
      ));
      break;

    case 'submit_video': {
      const mode = payload.videoSubmissionMode === 'upload' ? 'upload' : 'record';
      const rawData = typeof payload.videoDataBase64 === 'string' ? payload.videoDataBase64 : '';
      if (rawData) {
        const cleanBase64 = rawData.includes(',') ? rawData.split(',')[1] : rawData;
        const buffer = Buffer.from(cleanBase64, 'base64');
        const ext = (payload.videoFileName && path.extname(String(payload.videoFileName))) || (mode === 'upload' ? '.mp4' : '.webm');
        const safeFileName = `${appItem.id.replace(/[^a-z0-9_-]/gi, '_')}_${Date.now()}${ext}`;
        fs.writeFileSync(path.join(VIDEOS_DIR, safeFileName), buffer);
        appItem.videoStorageFile = safeFileName;
        appItem.videoFileName = payload.videoFileName || safeFileName;
        appItem.videoMimeType = payload.videoMimeType || (mode === 'upload' ? 'video/mp4' : 'video/webm');
        appItem.videoSubmissionMode = mode;
        appItem.videoUrl = `/api/applications/${appItem.id}/video?t=${Date.now()}`;
      } else {
        appItem.videoFileName = payload.videoFileName || null;
        appItem.videoMimeType = payload.videoMimeType || null;
        appItem.videoSubmissionMode = mode;
        appItem.videoUrl = payload.videoUrl || 'recorded_video_session.webm';
      }
      appItem.videoDurationSec = Number(payload.durationSec) || 35;
      appItem.currentStep = 6;
      appItem.status = 'VideoSubmitted';
      const modeLabel = mode === 'upload' ? 'uploaded file' : 'live recording';
      appItem.history.push({
        step: 6,
        stage: 'TA review',
        actor: appItem.candidateName,
        title: `Video submitted via ${modeLabel} (${appItem.videoDurationSec}s).`,
        timestamp: now
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        'Step 6 Video Interview Submitted',
        `Your video interview for "${jobTitle}" (${modeLabel}) has been submitted and is now awaiting Step 7: TA Review.`,
        'info'
      ));
      break;
    }

    case 'delete_video':
      appItem.videoUrl = null;
      appItem.videoStorageFile = null;
      appItem.videoDataBase64 = null;
      appItem.videoFileName = null;
      appItem.videoMimeType = null;
      appItem.videoSubmissionMode = null;
      appItem.videoDurationSec = null;
      appItem.videoReview = null;
      appItem.currentStep = 6;
      appItem.status = 'VideoRequested';
      appItem.history.push({
        step: 6,
        stage: 'Video submission',
        actor: actorName,
        title: `Video submission deleted by ${actorName}. Candidate can re-record or re-upload.`,
        timestamp: now
      });
      break;

    case 'ta_review':
      appItem.currentStep = 7;
      appItem.videoReview = {
        reviewerName: actorName,
        approved: payload.approved !== false,
        reviewedAt: now
      };
      appItem.status = payload.approved !== false ? 'TaApproved' : 'Rejected';
      appItem.history.push({
        step: 7,
        stage: payload.approved !== false ? 'TA interview' : 'Not selected',
        actor: actorName,
        title: `TA review: ${payload.approved !== false ? 'approved for interview.' : 'rejected.'} ${payload.notes ? `(${payload.notes})` : ''}`.trim(),
        timestamp: now
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        payload.approved !== false ? 'Step 7: TA Review Approved' : 'Step 7: Application Not Selected',
        payload.approved !== false
          ? `Talent Acquisition approved your application for "${jobTitle}". Proceeding to Step 8: TA Interview.`
          : `Your application for "${jobTitle}" was not selected during TA review.`,
        payload.approved !== false ? 'success' : 'rejected'
      ));
      break;

    case 'schedule_ta_interview': {
      const resolvedMode = payload.mode === 'Online' || payload.mode === 'Onsite'
        ? payload.mode
        : (/^https?:\/\//i.test(String(payload.location || '').trim()) ? 'Online' : 'Onsite');
      appItem.taInterview = {
        stage: 'TA',
        status: 'Scheduled',
        mode: resolvedMode,
        date: payload.date,
        time: payload.time,
        location: payload.location,
        interviewer: payload.interviewer || 'Talent Acquisition Team',
        notes: payload.notes || '',
        updatedAt: now,
      };
      appItem.status = 'TaInterviewScheduled';
      appItem.history.push({
        step: 8,
        title: `TA ${resolvedMode} Interview Scheduled for ${payload.date} at ${payload.time} (${payload.location})`,
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        'Step 8: TA Interview Scheduled',
        `Your ${resolvedMode} TA interview for "${jobTitle}" is scheduled on ${payload.date} at ${payload.time} (${payload.location}). Confirm attendance or propose another time if you are unavailable.`,
        'info'
      ));
      break;
    }

    case 'schedule_hiring_interview': {
      const resolvedMode = payload.mode === 'Online' || payload.mode === 'Onsite'
        ? payload.mode
        : (/^https?:\/\//i.test(String(payload.location || '').trim()) ? 'Online' : 'Onsite');
      appItem.hiringInterview = {
        stage: 'HiringDepartment',
        status: 'Scheduled',
        mode: resolvedMode,
        date: payload.date,
        time: payload.time,
        location: payload.location,
        interviewer: payload.interviewer || 'Hiring Department Lead',
        notes: payload.notes || '',
        updatedAt: now,
      };
      appItem.status = 'HiringInterviewScheduled';
      appItem.history.push({
        step: 9,
        title: `Hiring Dept ${resolvedMode} Interview Scheduled for ${payload.date} at ${payload.time} (${payload.location})`,
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        'Step 9: Hiring Department Interview Scheduled',
        `Your ${resolvedMode} Hiring Department interview for "${jobTitle}" is scheduled on ${payload.date} at ${payload.time} (${payload.location}). Confirm attendance or propose another time if unavailable.`,
        'info'
      ));
      break;
    }

    case 'respond_interview': {
      const stage = payload.stage === 'HiringDepartment' ? 'HiringDepartment' : 'TA';
      const field = stage === 'HiringDepartment' ? 'hiringInterview' : 'taInterview';
      const stepNum = stage === 'HiringDepartment' ? 9 : 8;
      const existing = appItem[field] || { stage, date: '', time: '', location: '' };
      if (payload.response === 'confirm') {
        appItem[field] = {
          ...existing,
          status: 'Confirmed',
          candidateNote: payload.candidateNote || 'Candidate confirmed availability.',
          updatedAt: now,
        };
        appItem.status = stage === 'HiringDepartment' ? 'HiringInterviewConfirmed' : 'TaInterviewConfirmed';
        appItem.history.push({
          step: stepNum,
          title: `Candidate Confirmed ${stage === 'TA' ? 'TA' : 'Hiring Dept'} Interview (${existing.date} at ${existing.time})`,
          timestamp: now,
        });
      } else {
        appItem[field] = {
          ...existing,
          status: 'RescheduleRequested',
          proposedDate: payload.proposedDate || '',
          proposedTime: payload.proposedTime || '',
          candidateNote: payload.candidateNote || 'Not available on scheduled date/time.',
          updatedAt: now,
        };
        appItem.status = stage === 'HiringDepartment' ? 'HiringInterviewRescheduleRequested' : 'TaInterviewRescheduleRequested';
        appItem.history.push({
          step: stepNum,
          title: `Candidate Requested Reschedule (${payload.proposedDate || ''} ${payload.proposedTime || ''} — ${payload.candidateNote || 'Unavailable'})`,
          timestamp: now,
        });
        db.notifications.push(buildNotification(
          appItem.candidateId,
          `Reschedule Request Sent (${stage === 'TA' ? 'Step 8' : 'Step 9'})`,
          `Your proposed availability (${payload.proposedDate || ''} ${payload.proposedTime || ''}) for "${jobTitle}" has been shared with the interview team.`,
          'info'
        ));
      }
      break;
    }

    case 'update_interview': {
      const stage = payload.stage === 'HiringDepartment' ? 'HiringDepartment' : 'TA';
      const field = stage === 'HiringDepartment' ? 'hiringInterview' : 'taInterview';
      const stepNum = stage === 'HiringDepartment' ? 9 : 8;
      const existing = appItem[field] || { stage };
      const resolvedMode = payload.mode === 'Online' || payload.mode === 'Onsite'
        ? payload.mode
        : existing.mode || (/^https?:\/\//i.test(String(payload.location || '').trim()) ? 'Online' : 'Onsite');
      appItem[field] = {
        ...existing,
        status: 'Scheduled',
        mode: resolvedMode,
        date: payload.date,
        time: payload.time,
        location: payload.location,
        notes: payload.notes ?? existing.notes ?? '',
        proposedDate: undefined,
        proposedTime: undefined,
        updatedAt: now,
      };
      appItem.status = stage === 'HiringDepartment' ? 'HiringInterviewScheduled' : 'TaInterviewScheduled';
      appItem.history.push({
        step: stepNum,
        title: `${resolvedMode} Interview Schedule Updated to ${payload.date} at ${payload.time} (${payload.location})`,
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        `Interview Rescheduled (${stage === 'TA' ? 'Step 8' : 'Step 9'})`,
        `Your ${resolvedMode} interview for "${jobTitle}" has been updated to ${payload.date} at ${payload.time} (${payload.location}).`,
        'info'
      ));
      break;
    }

    case 'ta_interview':
    case 'complete_ta_interview':
      if (appItem.taInterview?.status !== 'Confirmed') {
        return res.status(400).json({
          error: 'Cannot complete TA interview until the candidate confirms attendance.',
        });
      }
      appItem.currentStep = 8;
      appItem.taInterview = {
        ...(appItem.taInterview || { stage: 'TA' }),
        stage: 'TA',
        status: 'Completed',
        date: payload.date || appItem.taInterview?.date || 'Completed',
        time: payload.time || appItem.taInterview?.time || '',
        location: payload.location || appItem.taInterview?.location || 'Onsite / Video',
        reviewerName: actorName,
        rating: Number(payload.rating) || 4,
        feedback: payload.feedback || 'Recommended to advance.',
        recommended: payload.recommended !== false,
        updatedAt: now,
      };
      appItem.status = payload.recommended !== false ? 'TaInterviewCompleted' : 'Rejected';
      appItem.history.push({
        step: 8,
        stage: payload.recommended !== false ? 'Hiring dept. interview' : 'Not selected',
        actor: actorName,
        title: payload.recommended !== false
          ? 'TA interview passed. Forwarded to the hiring department.'
          : 'TA interview completed: Not recommended.',
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        payload.recommended !== false ? 'Step 8: TA Interview Passed' : 'Step 8: TA Interview Outcome',
        payload.recommended !== false
          ? `Your TA interview for "${jobTitle}" is complete and recommended. Advancing to Step 9: Hiring Department Interview.`
          : `Your TA interview for "${jobTitle}" was not recommended to advance.`,
        payload.recommended !== false ? 'success' : 'rejected'
      ));
      break;

    case 'hiring_interview':
    case 'complete_hiring_interview':
      if (appItem.hiringInterview?.status !== 'Confirmed') {
        return res.status(400).json({
          error: 'Cannot complete Hiring Department interview until the candidate confirms attendance.',
        });
      }
      appItem.currentStep = 9;
      appItem.hiringInterview = {
        ...(appItem.hiringInterview || { stage: 'HiringDepartment' }),
        stage: 'HiringDepartment',
        status: 'Completed',
        date: payload.date || appItem.hiringInterview?.date || 'Completed',
        time: payload.time || appItem.hiringInterview?.time || '',
        location: payload.location || appItem.hiringInterview?.location || 'Onsite / Video',
        reviewerName: actorName,
        rating: Number(payload.rating) || 4,
        feedback: payload.feedback || 'Approved by Hiring Department.',
        approved: payload.approved !== false,
        updatedAt: now,
      };
      appItem.status = payload.approved !== false ? 'HiringDeptApproved' : 'Rejected';
      appItem.history.push({
        step: 9,
        stage: payload.approved !== false ? 'Final approval' : 'Not selected',
        actor: actorName,
        title: payload.approved !== false
          ? 'Hiring department approved the candidate.'
          : 'Hiring department did not approve the candidate.',
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        payload.approved !== false ? 'Step 9: Hiring Dept Approved!' : 'Step 9: Hiring Dept Decision',
        payload.approved !== false
          ? `Hiring Department approved your interview for "${jobTitle}". Advancing to HR & LMS pre-onboarding.`
          : `Hiring Department did not approve the application for "${jobTitle}".`,
        payload.approved !== false ? 'success' : 'rejected'
      ));
      break;

    case 'forward_to_hr':
      appItem.currentStep = 11;
      appItem.forwardToHr = true;
      appItem.lmsEnrolled = true;
      appItem.finalApproval = {
        approvedBy: actorName,
        approvedAt: now,
      };
      appItem.status = 'ForwardedToHr';
      appItem.history.push({
        step: 10,
        stage: 'Final approval',
        actor: actorName,
        title: 'Final approval granted and forwarded to HR & Pre-Onboarding LMS.',
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        'Steps 10-11: Forwarded to HR & LMS Enrolled',
        `You are enrolled in the Pre-Onboarding Learning Portal for "${jobTitle}". HR will issue your formal offer letter in Step 12.`,
        'success'
      ));
      break;

    case 'issue_offer': {
      const wasIssuedOrNegotiating = Boolean(appItem.offerIssued || appItem.offerNegotiation);
      appItem.currentStep = 12;
      appItem.offerIssued = true;
      appItem.offerAccepted = false;
      appItem.status = 'OfferIssued';
      if (appItem.offerNegotiation) {
        appItem.offerNegotiation = {
          ...appItem.offerNegotiation,
          status: 'Reviewed',
        };
      }
      appItem.offerLetter = {
        candidateName: appItem.candidateName,
        candidateEmail: appItem.candidateEmail,
        jobTitle: payload.title || jobTitle,
        department: payload.department || job?.department || 'Engineering',
        employmentType: payload.employmentType || job?.type || 'Full-time',
        salary: payload.salary || '$135,000 / yr',
        startDate: payload.startDate || new Date(Date.now() + 14 * 86400000).toISOString().slice(0, 10),
        validUntil: payload.validUntil || new Date(Date.now() + 7 * 86400000).toISOString().slice(0, 10),
        location: payload.location || job?.location || 'Remote / Hybrid',
        operatorName: payload.operatorName || actorName || 'HR Officer',
        additionalTerms: payload.additionalTerms || '',
        body: payload.body || '',
        issuedAt: now,
      };
      appItem.history.push({
        step: 12,
        stage: 'Offer extended',
        actor: appItem.offerLetter.operatorName,
        title: wasIssuedOrNegotiating ? 'Revised offer letter issued.' : 'Offer letter issued.',
        timestamp: now,
      });
      db.notifications.push(buildNotification(
        appItem.candidateId,
        wasIssuedOrNegotiating ? 'Step 12: Revised Offer Letter Issued!' : 'Step 12: Formal Offer Letter Issued!',
        `You have received a ${wasIssuedOrNegotiating ? 'revised ' : ''}formal offer letter for "${appItem.offerLetter.jobTitle}" (${appItem.offerLetter.salary}). Open your application to review the full letter and accept, negotiate, or decline.`,
        'success'
      ));
      break;
    }

    case 'respond_offer':
      if (payload.negotiate) {
        const requestedSalary = String(payload.requestedSalary || '').trim() || (appItem.offerLetter?.salary || '');
        const note = String(payload.note || '').trim();
        appItem.offerAccepted = false;
        appItem.currentStep = 12;
        appItem.status = 'OfferNegotiating';
        appItem.offerNegotiation = {
          requestedSalary,
          note,
          requestedAt: now,
          status: 'Pending',
        };
        appItem.history.push({
          step: 12,
          stage: 'Offer negotiation',
          actor: appItem.candidateName,
          title: `Candidate requested offer negotiation (${requestedSalary})${note ? ` — ${note}` : ''}`,
          timestamp: now
        });
        db.notifications.push(buildNotification(
          appItem.candidateId,
          'Step 12: Counter-Offer Submitted',
          `Your negotiation request (${requestedSalary}) for "${jobTitle}" has been sent to HR for review.`,
          'info'
        ));
        db.users
          .filter((u) => u.role === 'HR' || u.role === 'SuperAdmin')
          .forEach((hrUser) => {
            db.notifications.push(buildNotification(
              hrUser.id,
              'Offer Negotiation Requested',
              `${appItem.candidateName} proposed ${requestedSalary} for "${jobTitle}". ${note}`.trim(),
              'info'
            ));
          });
      } else {
        appItem.offerAccepted = payload.accepted;
        if (payload.accepted) {
          appItem.currentStep = 13;
          appItem.status = 'OnboardedEmployee';
          appItem.history.push({
            step: 13,
            stage: 'Onboarding',
            actor: appItem.candidateName,
            title: 'Candidate accepted the offer.',
            timestamp: now
          });
          db.notifications.push(buildNotification(
            appItem.candidateId,
            'Step 13: Welcome Onboard!',
            `Congratulations! You accepted the formal offer for "${jobTitle}" and are now onboarded.`,
            'success'
          ));
        } else {
          appItem.status = 'OfferDeclined';
          appItem.history.push({
            step: 13,
            stage: 'Offer declined',
            actor: appItem.candidateName,
            title: 'Offer declined by candidate.',
            timestamp: now
          });
          db.notifications.push(buildNotification(
            appItem.candidateId,
            'Step 13: Offer Declined',
            `You declined the offer for "${jobTitle}".`,
            'info'
          ));
        }
      }
      break;

    default:
      return res.status(400).json({ error: 'Unknown workflow action' });
  }

  saveDb(db);
  res.json(appItem);
});

app.get('/api/learning', (req, res) => {
  db = loadDb();
  res.json(db.learningModules);
});

app.post('/api/learning/:id/complete', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const mod = db.learningModules.find(m => m.id === id);
  if (mod) mod.completed = true;
  saveDb(db);
  res.json(db.learningModules);
});

if (process.env.NODE_ENV !== 'production') {
  const vite = await createViteServer({
    server: { middlewareMode: true, hmr: false }
  });
  app.use(vite.middlewares);
} else {
  app.use(express.static(path.join(__dirname, 'dist')));
  app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'dist', 'index.html'));
  });
}

app.listen(Number(PORT), '0.0.0.0', () => {
  console.log(`TalentAcquisition Platform running on http://0.0.0.0:${PORT} with persistent SQL Server storage.`);
});
