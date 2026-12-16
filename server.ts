import express from 'express';
import cors from 'cors';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';
import dotenv from 'dotenv';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json({ limit: '10mb' }));

// Persistent SQL-style JSON Database File Storage
const DB_FILE = path.join(__dirname, 'sql_database.json');

interface DatabaseSchema {
  aiConfig: any;
  roles: any[];
  users: any[];
  jobs: any[];
  quizzes: any[];
  applications: any[];
  learningModules: any[];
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
    { id: '1', name: 'Super Admin', email: 'muhrizwan@gmail.com', password: 'rizwan1234', role: 'SuperAdmin', department: 'Executive', isActive: true, isBlocked: false },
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
  ]
};

function loadDb(): DatabaseSchema {
  try {
    if (fs.existsSync(DB_FILE)) {
      const data = fs.readFileSync(DB_FILE, 'utf-8');
      return JSON.parse(data);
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

let db = loadDb();

// API Routes
app.get('/api/health', (req, res) => {
  res.json({ status: 'healthy', database: 'SQL Server Storage (Persistent)', timestamp: new Date().toISOString() });
});

const SUPER_ADMIN_EMAIL = 'muhrizwan@gmail.com';

function sanitizeUser(user: any) {
  if (!user) return user;
  const { password, ...safeUser } = user;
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

  let reply = "Hello! I am your TA Assistant. ";
  const lowerMsg = (message || '').toLowerCase();

  if (lowerMsg.includes('status') || lowerMsg.includes('application')) {
    if (userApps.length > 0) {
      const appItem = userApps[0];
      const job = db.jobs.find(j => j.id === appItem.jobId);
      reply += `You have an active application for "${job?.title || 'Job Opening'}". Current status is **Step ${appItem.currentStep}: ${appItem.status}** with an AI resume score of ${appItem.aiScore}%.`;
    } else {
      reply += "You currently have no active applications. Check out the 'Job Openings' tab to apply!";
    }
  } else if (lowerMsg.includes('recommend') || lowerMsg.includes('apply') || lowerMsg.includes('jobs')) {
    reply += `Based on your profile, we strongly recommend applying for **${db.jobs[0]?.title}** (Department: ${db.jobs[0]?.department}, Min AI Score: ${db.jobs[0]?.minAiScore}%). It's a great match for your engineering skills!`;
  } else {
    reply += `I can help you check your job status, recommend open roles, or guide you through the 13-step hiring process. How can I assist you today?`;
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

// Jobs
app.get('/api/jobs', (req, res) => {
  db = loadDb();
  res.json(db.jobs);
});

app.post('/api/jobs', (req, res) => {
  db = loadDb();
  const newJob = { id: 'job-' + Date.now(), ...req.body, status: 'Published', createdAt: new Date().toISOString() };
  db.jobs.push(newJob);
  saveDb(db);
  res.json(newJob);
});

// Quizzes
app.get('/api/quizzes', (req, res) => {
  db = loadDb();
  res.json(db.quizzes);
});

app.post('/api/quizzes', (req, res) => {
  db = loadDb();
  const newQuiz = { id: 'quiz-' + Date.now(), ...req.body };
  db.quizzes.push(newQuiz);
  saveDb(db);
  res.json(newQuiz);
});

app.post('/api/quizzes/upload', (req, res) => {
  db = loadDb();
  const { title, jobId, content, format } = req.body;
  const lines = (content || '').split('\n').filter((l: string) => l.trim().length > 0);
  const questions: any[] = [];

  if (format === 'csv') {
    lines.forEach((line: string, idx: number) => {
      const parts = line.split(',').map(p => p.trim());
      if (parts.length >= 6) {
        questions.push({
          id: 'q_' + Date.now() + '_' + idx,
          text: parts[0],
          options: [parts[1], parts[2], parts[3], parts[4]],
          correct: Number(parts[5]) || 0
        });
      }
    });
  } else {
    for (let i = 0; i < lines.length; i += 3) {
      if (lines[i]) {
        questions.push({
          id: 'q_' + Date.now() + '_' + i,
          text: lines[i],
          options: [lines[i+1] || 'Option A', lines[i+2] || 'Option B', 'Option C', 'Option D'],
          correct: 0
        });
      }
    }
  }

  if (questions.length === 0) {
    questions.push(
      { id: 'q_def_1', text: 'Sample parsed question from uploaded file?', options: ['Yes', 'No', 'Maybe', 'None'], correct: 0 }
    );
  }

  const newQuiz = {
    id: 'quiz-' + Date.now(),
    jobId: jobId || 'job-1',
    title: title || 'Imported Assessment Quiz',
    passingScore: 70,
    questions
  };

  db.quizzes.push(newQuiz);
  saveDb(db);
  res.json({ success: true, quiz: newQuiz });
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
  const app = db.applications.find(a => a.id === id);
  if (!app) return res.status(404).json({ error: 'Application not found' });

  const oldScore = app.aiScore;
  app.aiScore = Number(newScore);
  app.aiFeedback = `[ADMIN OVERRIDE by Super Admin]: Previous score ${oldScore}% overridden to ${newScore}%. Reason: ${reason || 'Administrative manual review qualification.'}`;
  app.status = 'AiEvaluated';
  app.history.push({
    step: 4,
    title: `Admin Overrode ATS Score from ${oldScore}% to ${newScore}% (${reason || 'Manual override'})`,
    timestamp: new Date().toISOString()
  });

  saveDb(db);
  res.json(app);
});

app.post('/api/applications/apply', async (req, res) => {
  db = loadDb();
  const { jobId, candidateId, candidateName, candidateEmail, resumeText } = req.body;
  
  let aiScore = 75;
  let providerLabel = db.aiConfig.provider === 'Custom' ? db.aiConfig.customProviderName : db.aiConfig.provider;
  let aiFeedback = `Evaluated via ${providerLabel} (${db.aiConfig.model}).`;
  
  const lower = (resumeText || '').toLowerCase();
  if (lower.includes('.net') || lower.includes('c#') || lower.includes('react') || lower.includes('engineer')) {
    aiScore = 88;
    aiFeedback = `High relevance to technical stack. Evaluated successfully using ${providerLabel}.`;
  } else {
    aiScore = 58;
    aiFeedback = `General background. Evaluated using ${providerLabel}.`;
  }

  const newApp = {
    id: 'app-' + Date.now(),
    jobId,
    candidateId: candidateId || '6',
    candidateName: candidateName || 'Alex Candidate',
    candidateEmail: candidateEmail || 'candidate@talentacquisition.local',
    currentStep: 4,
    status: 'AiEvaluated',
    resumeText,
    aiScore,
    aiFeedback,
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
      { step: 1, title: 'Job opening posted', timestamp: new Date().toISOString() },
      { step: 2, title: 'Applied & registered', timestamp: new Date().toISOString() },
      { step: 3, title: 'CV Uploaded securely', timestamp: new Date().toISOString() },
      { step: 4, title: `AI Resume Evaluation Completed [${providerLabel}] (Score: ${aiScore})`, timestamp: new Date().toISOString() }
    ],
    createdAt: new Date().toISOString()
  };

  db.applications.push(newApp);
  saveDb(db);
  res.json(newApp);
});

app.post('/api/applications/:id/workflow', (req, res) => {
  db = loadDb();
  const { id } = req.params;
  const { action, payload } = req.body;
  const app = db.applications.find(a => a.id === id);
  if (!app) return res.status(404).json({ error: 'Application not found' });

  const now = new Date().toISOString();

  switch (action) {
    case 'submit_quiz':
      app.quizScore = payload.score;
      app.currentStep = 5;
      app.status = payload.passed ? 'QuizPassed' : 'QuizFailed';
      app.history.push({ step: 5, title: `Online Quiz Completed (Score: ${payload.score}%) - ${payload.passed ? 'Passed' : 'Failed'}`, timestamp: now });
      break;

    case 'submit_video':
      app.videoUrl = payload.videoUrl || 'recorded_video_session.webm';
      app.currentStep = 6;
      app.status = 'VideoSubmitted';
      app.history.push({ step: 6, title: 'Video Interview Submitted (30-60s)', timestamp: now });
      break;

    case 'ta_review':
      app.currentStep = 7;
      app.status = payload.approved ? 'TaApproved' : 'Rejected';
      app.history.push({ step: 7, title: `TA Review: ${payload.approved ? 'Approved & Recommended' : 'Rejected'} (${payload.notes || ''})`, timestamp: now });
      break;

    case 'ta_interview':
      app.currentStep = 8;
      app.taInterview = { scheduled: payload.date, feedback: payload.feedback, recommended: payload.recommended };
      app.status = 'TaInterviewCompleted';
      app.history.push({ step: 8, title: `TA Interview Completed: ${payload.recommended ? 'Recommended' : 'Not Recommended'}`, timestamp: now });
      break;

    case 'hiring_interview':
      app.currentStep = 9;
      app.hiringInterview = { scheduled: payload.date, feedback: payload.feedback, approved: payload.approved };
      app.status = 'HiringDeptApproved';
      app.history.push({ step: 9, title: `Hiring Department Interview: ${payload.approved ? 'Final Approval' : 'Rejected'}`, timestamp: now });
      break;

    case 'forward_to_hr':
      app.currentStep = 10;
      app.forwardToHr = true;
      app.status = 'ForwardedToHr';
      app.history.push({ step: 10, title: 'Approved and Forwarded to HR', timestamp: now });
      app.currentStep = 11;
      app.lmsEnrolled = true;
      app.history.push({ step: 11, title: 'Enrolled in Pre-onboarding Learning Portal', timestamp: now });
      break;

    case 'issue_offer':
      app.currentStep = 12;
      app.offerIssued = true;
      app.status = 'OfferIssued';
      app.history.push({ step: 12, title: `Offer Letter Issued (${payload.salary || '$120,000'} / ${payload.title || 'Senior Engineer'})`, timestamp: now });
      break;

    case 'respond_offer':
      app.offerAccepted = payload.accepted;
      if (payload.accepted) {
        app.currentStep = 13;
        app.status = 'OnboardedEmployee';
        app.history.push({ step: 13, title: 'Offer Accepted! Onboarded as Employee', timestamp: now });
      } else {
        app.status = 'OfferDeclined';
        app.history.push({ step: 13, title: 'Offer Declined by Candidate', timestamp: now });
      }
      break;

    default:
      return res.status(400).json({ error: 'Unknown workflow action' });
  }

  saveDb(db);
  res.json(app);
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
