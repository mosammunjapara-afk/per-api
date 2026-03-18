// ================================================
//   CARYANAMS - KHUD KI CALLING API
//   Version: 2.0
//   API Key: CY-MMVXPLKS-07697E8E9E2255A4D21813D8981C37C5
// ================================================

const express = require('express');
const crypto  = require('crypto');
const cors    = require('cors');
const fs      = require('fs');
const app     = express();
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(cors());

// ── AAPKI API CREDENTIALS ────────────────────────
const MY_API_KEY   = 'CY-MMVXPLKS-07697E8E9E2255A4D21813D8981C37C5';
const MY_SID       = 'CYE513479BF6FD55A9F3D9EB05';
const MY_TOKEN     = '9FFB9301FBE410EE766EE086ECE6ED1C0BF6E84F4DCDBB1D';
const ADMIN_PASS   = 'CarYanams@2024';

// ── SIP TRUNK CONFIG (Tata/Airtel se milega) ─────
// Ye values Tata Tele ya Airtel SIP lene ke baad fill karo
const SIP_CONFIG = {
  server:   process.env.SIP_SERVER   || 'sip.tatatel.co.in',
  username: process.env.SIP_USERNAME || 'YOUR_SIP_USERNAME',
  password: process.env.SIP_PASSWORD || 'YOUR_SIP_PASSWORD',
  number:   process.env.SIP_NUMBER   || '+917900001234',
};

// ── IN-MEMORY DATABASE ────────────────────────────
let DB = { leads: [], calls: [], queue: [] };

// ── 6 TELECALLERS ────────────────────────────────
const AGENTS = [
  { id:1, name:'Telecaller 1', phone:'', busy:false, calls:0 },
  { id:2, name:'Telecaller 2', phone:'', busy:false, calls:0 },
  { id:3, name:'Telecaller 3', phone:'', busy:false, calls:0 },
  { id:4, name:'Telecaller 4', phone:'', busy:false, calls:0 },
  { id:5, name:'Telecaller 5', phone:'', busy:false, calls:0 },
  { id:6, name:'Telecaller 6', phone:'', busy:false, calls:0 },
];

// ── API KEY MIDDLEWARE ─────────────────────────────
function auth(req, res, next) {
  const key = req.headers['x-api-key'] || req.query.api_key;
  if (key !== MY_API_KEY) {
    return res.status(403).json({ error:'Invalid API key', hint:'Header: x-api-key: '+MY_API_KEY });
  }
  next();
}

// ── ROUND ROBIN ASSIGN ────────────────────────────
let lastAgent = 0;
function getNextAgent() {
  for (let i = 0; i < AGENTS.length; i++) {
    const idx = (lastAgent + i) % AGENTS.length;
    if (!AGENTS[idx].busy && AGENTS[idx].phone) {
      lastAgent = (idx + 1) % AGENTS.length;
      return AGENTS[idx];
    }
  }
  return null;
}

// ════════════════════════════════════════════════════
//   MAIN ENDPOINTS
// ════════════════════════════════════════════════════

// ── 1. CALL TRIGGER ───────────────────────────────
// POST /api/call
// Header: x-api-key: CY-MMVXPLKS-07697E8E9E2255A4D21813D8981C37C5
app.post('/api/call', auth, async (req, res) => {
  const { userPhone, carData } = req.body;
  if (!userPhone) return res.status(400).json({ error:'userPhone required' });

  // Lead save karo
  const lead = {
    id: DB.leads.length + 1,
    userPhone,
    carData: carData || {},
    status: 'pending',
    createdAt: new Date().toISOString()
  };
  DB.leads.push(lead);

  // Free agent dhundho
  const agent = getNextAgent();
  if (!agent) {
    DB.queue.push({ leadId: lead.id, userPhone, queuedAt: new Date().toISOString() });
    return res.json({
      success: true,
      status: 'queued',
      message: 'Sab agents busy hain — queue mein add ho gaya',
      leadId: lead.id,
      position: DB.queue.length
    });
  }

  agent.busy = true;
  agent.calls++;
  lead.assignedTo = agent.id;
  lead.status = 'calling';

  // Call log
  const callLog = {
    id: DB.calls.length + 1,
    leadId: lead.id,
    userPhone,
    agentId: agent.id,
    agentName: agent.name,
    startTime: new Date().toISOString(),
    status: 'initiated',
    carData
  };
  DB.calls.push(callLog);

  // ── ASTERISK AMI CALL ──────────────────────────
  // Ye tab kaam karega jab server pe Asterisk install ho
  // aur SIP trunk connected ho
  //
  // const ami = require('asterisk-manager')(5038,'localhost','admin',process.env.AMI_PASS,true);
  // ami.action({
  //   action:   'Originate',
  //   channel:  `SIP/${agent.id}`,
  //   exten:    userPhone.replace(/^0/, ''),
  //   context:  'caryanams',
  //   priority: 1,
  //   callerid: `CarYanams <${SIP_CONFIG.number}>`,
  //   timeout:  30000,
  //   variable: `LEAD_ID=${lead.id}`,
  //   async:    true
  // });
  // ───────────────────────────────────────────────

  // Agent free karo after call (simulation)
  setTimeout(() => {
    agent.busy = false;
    callLog.status = 'completed';
    callLog.endTime = new Date().toISOString();
    processQueue();
  }, 180000);

  res.json({
    success:     true,
    status:      'calling',
    message:     `${agent.name} call kar raha hai ${userPhone} ko!`,
    leadId:      lead.id,
    callId:      callLog.id,
    assignedTo:  agent.name,
    apiKey:      MY_API_KEY,
    sid:         MY_SID
  });
});

function processQueue() {
  if (!DB.queue.length) return;
  const agent = getNextAgent();
  if (!agent) return;
  const next = DB.queue.shift();
  agent.busy = true;
  console.log(`Queue: Calling ${next.userPhone} via ${agent.name}`);
}

// ── 2. SAVE LEAD ONLY ────────────────────────────
app.post('/api/lead', auth, (req, res) => {
  const lead = { id: DB.leads.length+1, ...req.body, createdAt: new Date().toISOString() };
  DB.leads.push(lead);
  res.json({ success:true, leadId:lead.id });
});

// ── 3. ALL LEADS ─────────────────────────────────
app.get('/api/leads', auth, (req,res) => {
  res.json({ total:DB.leads.length, leads:DB.leads });
});

// ── 4. CALL HISTORY ──────────────────────────────
app.get('/api/calls', auth, (req,res) => {
  res.json({ total:DB.calls.length, calls:DB.calls });
});

// ── 5. AGENTS STATUS ─────────────────────────────
app.get('/api/agents', auth, (req,res) => {
  res.json({
    total:     AGENTS.length,
    available: AGENTS.filter(a=>!a.busy).length,
    busy:      AGENTS.filter(a=>a.busy).length,
    queue:     DB.queue.length,
    agents:    AGENTS
  });
});

// ── 6. UPDATE AGENT PHONE ────────────────────────
app.post('/api/agents/:id/phone', auth, (req,res) => {
  const agent = AGENTS.find(a=>a.id==req.params.id);
  if (!agent) return res.status(404).json({ error:'Agent not found' });
  agent.phone = req.body.phone;
  agent.name  = req.body.name || agent.name;
  res.json({ success:true, agent });
});

// ── 7. STATS ─────────────────────────────────────
app.get('/api/stats', auth, (req,res) => {
  const today = new Date().toDateString();
  res.json({
    totalLeads:   DB.leads.length,
    totalCalls:   DB.calls.length,
    todayCalls:   DB.calls.filter(c=>new Date(c.startTime).toDateString()===today).length,
    queueLength:  DB.queue.length,
    freeAgents:   AGENTS.filter(a=>!a.busy).length,
    busyAgents:   AGENTS.filter(a=>a.busy).length,
  });
});

// ── 8. WEBHOOK (call status update) ──────────────
app.post('/webhook/status', (req,res) => {
  const { callId, status, duration } = req.body;
  const c = DB.calls.find(x=>x.id==callId);
  if (c) {
    c.status   = status;
    c.duration = duration;
    c.endTime  = new Date().toISOString();
    const ag   = AGENTS.find(a=>a.id===c.agentId);
    if (ag) ag.busy = false;
    processQueue();
  }
  res.json({ ok:true });
});

// ── 9. API INFO ───────────────────────────────────
app.get('/', (req,res) => {
  res.json({
    name:    'CarYanams Calling API',
    version: '2.0',
    owner:   'Luxurya Cars Pvt Ltd',
    apiKey:  MY_API_KEY,
    sid:     MY_SID,
    status:  'running',
    endpoints: {
      call:    'POST /api/call',
      lead:    'POST /api/lead',
      leads:   'GET  /api/leads',
      calls:   'GET  /api/calls',
      agents:  'GET  /api/agents',
      stats:   'GET  /api/stats',
    }
  });
});

// ── START ─────────────────────────────────────────
const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`
╔══════════════════════════════════════════════════╗
║       CARYANAMS CALLING API — RUNNING!           ║
╠══════════════════════════════════════════════════╣
║                                                  ║
║  API KEY:                                        ║
║  CY-MMVXPLKS-07697E8E9E2255A4D21813D8981C37C5   ║
║                                                  ║
║  SID   : CYE513479BF6FD55A9F3D9EB05             ║
║  PORT  : ${PORT}                                    ║
║  URL   : http://localhost:${PORT}                   ║
║                                                  ║
╠══════════════════════════════════════════════════╣
║  POST /api/call    ← Call trigger karo           ║
║  GET  /api/leads   ← Sab leads dekho             ║
║  GET  /api/stats   ← Dashboard stats             ║
╚══════════════════════════════════════════════════╝
  `);
});

module.exports = app;
