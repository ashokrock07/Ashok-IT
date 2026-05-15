const express = require('express');
const cors = require('cors');
const bodyParser = require('body-parser');
const fs = require('fs');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;
const DB_PATH = path.join(__dirname, 'data', 'db.json');

app.use(cors());
app.use(bodyParser.json());
app.use(express.static(path.join(__dirname, 'public')));

function readDB() { return JSON.parse(fs.readFileSync(DB_PATH, 'utf8')); }
function writeDB(data) { fs.writeFileSync(DB_PATH, JSON.stringify(data, null, 2)); }

// Dashboard
app.get('/api/dashboard', (req, res) => {
  const db = readDB();
  const def = db.students.filter(s => s.fee_due > 0);
  res.json({
    totalStudents: db.students.length,
    defaultersCount: def.length,
    totalDue: def.reduce((s,d) => s + d.fee_due, 0),
    totalCollected: db.students.reduce((s,d) => s + d.fee_paid, 0),
    todayEnquiries: db.enquiries.length,
    pendingFollowups: db.enquiries.filter(e => e.status === 'followup').length,
    waMsgsSent: db.whatsapp_logs.length,
    activeBatches: db.batches.filter(b => b.status === 'ongoing').length
  });
});

// Students
app.get('/api/students', (req, res) => {
  const db = readDB();
  res.json(db.students.slice().sort((a,b) => b.created_at - a.created_at));
});
app.post('/api/students', (req, res) => {
  const db = readDB(); const now = Date.now();
  const s = { id: now, created_at: now, ...req.body };
  db.students.push(s); writeDB(db); res.json({ success: true, student: s });
});
app.put('/api/students/:id', (req, res) => {
  const db = readDB(); const i = db.students.findIndex(s => s.id == req.params.id);
  if(i<0) return res.status(404).json({error:'Not found'});
  db.students[i] = {...db.students[i], ...req.body}; writeDB(db);
  res.json({ success: true, student: db.students[i] });
});
app.delete('/api/students/:id', (req, res) => {
  const db = readDB(); db.students = db.students.filter(s => s.id != req.params.id);
  writeDB(db); res.json({ success: true });
});

// Fees
app.get('/api/fees/defaulters', (req, res) => {
  const db = readDB();
  res.json(db.students.filter(s => s.fee_due > 0).sort((a,b) => b.fee_due - a.fee_due));
});
app.post('/api/fees/remind/:id', (req, res) => {
  const db = readDB(); const s = db.students.find(x => x.id == req.params.id);
  if(!s) return res.status(404).json({error:'Not found'});
  const log = { id: Date.now(), student: s.name, phone: s.phone, type: 'fee_reminder',
    message: `Fee reminder sent to ${s.name} — Rs ${s.fee_due.toLocaleString()} due`,
    time: new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}), status: 'delivered' };
  db.whatsapp_logs.push(log); writeDB(db); res.json({ success: true, log });
});
app.post('/api/fees/remind-all', (req, res) => {
  const db = readDB();
  const def = db.students.filter(s => s.fee_due > 0);
  const logs = def.map(s => ({ id: Date.now()+Math.random(), student: s.name, phone: s.phone,
    type: 'fee_reminder', message: `Fee reminder sent to ${s.name} — Rs ${s.fee_due.toLocaleString()} due`,
    time: new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}), status: 'delivered' }));
  db.whatsapp_logs.push(...logs); writeDB(db); res.json({ success: true, count: logs.length });
});

// Enquiries
app.get('/api/enquiries', (req, res) => {
  const db = readDB();
  res.json(db.enquiries.slice().sort((a,b) => b.created_at - a.created_at));
});
app.post('/api/enquiries', (req, res) => {
  const db = readDB(); const now = Date.now();
  const e = { id: now, created_at: now, date: new Date().toISOString().split('T')[0], status: 'followup', ...req.body };
  db.enquiries.push(e);
  db.whatsapp_logs.push({ id: now+1, student: e.name, phone: e.phone, type: 'enquiry_reply',
    message: `Auto-reply sent for ${e.course} enquiry from ${e.name}`,
    time: new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}), status: 'delivered' });
  writeDB(db); res.json({ success: true, enquiry: e });
});
app.put('/api/enquiries/:id', (req, res) => {
  const db = readDB(); const i = db.enquiries.findIndex(e => e.id == req.params.id);
  if(i<0) return res.status(404).json({error:'Not found'});
  db.enquiries[i] = {...db.enquiries[i], ...req.body}; writeDB(db);
  res.json({ success: true });
});
app.delete('/api/enquiries/:id', (req, res) => {
  const db = readDB(); db.enquiries = db.enquiries.filter(e => e.id != req.params.id);
  writeDB(db); res.json({ success: true });
});

// Batches
app.get('/api/batches', (req, res) => { const db = readDB(); res.json(db.batches); });
app.post('/api/batches', (req, res) => {
  const db = readDB(); const b = { id: Date.now(), created_at: Date.now(), ...req.body };
  db.batches.push(b); writeDB(db); res.json({ success: true, batch: b });
});
app.put('/api/batches/:id', (req, res) => {
  const db = readDB(); const i = db.batches.findIndex(b => b.id == req.params.id);
  if(i<0) return res.status(404).json({error:'Not found'});
  db.batches[i] = {...db.batches[i], ...req.body}; writeDB(db); res.json({ success: true });
});
app.delete('/api/batches/:id', (req, res) => {
  const db = readDB(); db.batches = db.batches.filter(b => b.id != req.params.id);
  writeDB(db); res.json({ success: true });
});

// Staff
app.get('/api/staff', (req, res) => { const db = readDB(); res.json(db.staff); });
app.post('/api/staff', (req, res) => {
  const db = readDB(); const m = { id: Date.now(), created_at: Date.now(), status: 'active', ...req.body };
  db.staff.push(m); writeDB(db); res.json({ success: true, member: m });
});
app.put('/api/staff/:id', (req, res) => {
  const db = readDB(); const i = db.staff.findIndex(s => s.id == req.params.id);
  if(i<0) return res.status(404).json({error:'Not found'});
  db.staff[i] = {...db.staff[i], ...req.body}; writeDB(db); res.json({ success: true });
});
app.delete('/api/staff/:id', (req, res) => {
  const db = readDB(); db.staff = db.staff.filter(s => s.id != req.params.id);
  writeDB(db); res.json({ success: true });
});

// WhatsApp
app.get('/api/whatsapp/logs', (req, res) => {
  const db = readDB(); res.json(db.whatsapp_logs.slice().reverse().slice(0,30));
});
app.post('/api/whatsapp/bot', (req, res) => {
  const { message, phone } = req.body;
  const db = readDB();
  const msg = (message||'').toLowerCase().trim();
  const student = db.students.find(s => s.phone === phone);
  let reply = '';
  if(['hi','hello','hey','start'].includes(msg)) {
    reply = `Hello! Welcome to Ashok IT.\n\nHow can we help you today?\n\n1 — Course Details\n2 — Fee Enquiry\n3 — Book a Demo Class\n4 — Batch Timings\n5 — Placement Info\n\nReply with a number.`;
  } else if(msg==='1'||msg.includes('course')||msg.includes('java')||msg.includes('python')) {
    reply = `Courses at Ashok IT:\n\nDevelopment\nJava Full Stack — Rs 35,000\nPython Full Stack — Rs 35,000\nMERN Stack — Rs 38,000\n\nData and AI\nData Science — Rs 40,000\nMachine Learning — Rs 42,000\nPower BI — Rs 20,000\n\nCloud\nAWS DevOps — Rs 38,000\nSAP FICO — Rs 45,000\n\nReply DEMO to book a free class.`;
  } else if(msg==='2'||msg.includes('fee')||msg.includes('due')||msg.includes('payment')) {
    if(student && student.fee_due > 0) {
      reply = `Hello ${student.name},\n\nFee Details:\nCourse: ${student.course}\nTotal: Rs ${student.fee_total.toLocaleString()}\nPaid: Rs ${student.fee_paid.toLocaleString()}\nDue: Rs ${student.fee_due.toLocaleString()}\nDue Date: ${student.due_date||'Contact office'}\n\nPayment via Google Pay or PhonePe.\nContact: 040-XXXXXXX`;
    } else if(student) {
      reply = `Hello ${student.name},\n\nYour fees are fully paid. Thank you!\nCourse: ${student.course}\nProgress: ${student.progress||0}%\n\nKeep up the great work!`;
    } else {
      reply = `Please contact our office with your registered number for fee details.\nPhone: 040-XXXXXXX\nHours: 9am - 7pm, Mon to Sat`;
    }
  } else if(msg==='3'||msg==='demo'||msg.includes('demo')) {
    reply = `Book a Free Demo Class:\n\nJava Full Stack — Jun 2, 10:00 AM\nPython Full Stack — Jun 3, 11:00 AM\nData Science — Jun 4, 10:00 AM\nAWS DevOps — Jun 5, 3:00 PM\n\nReply with your name and preferred course to confirm.`;
  } else if(msg==='4'||msg.includes('batch')||msg.includes('timing')||msg.includes('schedule')) {
    reply = `Batch Timings at Ashok IT:\n\nMorning: 9:00 AM to 12:00 PM (Mon to Sat)\nEvening: 6:00 PM to 9:00 PM (Mon to Sat)\nWeekend: 9:00 AM to 1:00 PM (Sat and Sun)\n\nNext batch starts June 2.\nCall 040-XXXXXXX for seat availability.`;
  } else if(msg==='5'||msg.includes('placement')||msg.includes('job')||msg.includes('salary')) {
    reply = `Ashok IT Placement Record 2025:\n\nPlacement Rate: 89%\nAverage Package: Rs 4.5 LPA\nHighest Package: Rs 8.2 LPA\n\nHiring Partners:\nTCS, Infosys, Wipro, Accenture, HCL, Capgemini\n\nVisit our office for detailed placement reports.`;
  } else {
    reply = `Thank you for reaching out to Ashok IT.\n\nOur team will contact you shortly.\n\nPhone: 040-XXXXXXX\nHours: 9am to 7pm, Mon to Sat\n\nOr choose:\n1 Courses  2 Fee  3 Demo  4 Timings  5 Placement`;
  }
  const log = { id: Date.now(), student: student ? student.name : 'New Enquiry', phone,
    type: 'bot_reply', message: `Bot: ${reply.substring(0,55)}...`,
    time: new Date().toLocaleTimeString('en-IN',{hour:'2-digit',minute:'2-digit'}), status: 'delivered' };
  db.whatsapp_logs.push(log); writeDB(db);
  res.json({ success: true, reply });
});

app.get('*', (req, res) => res.sendFile(path.join(__dirname, 'public', 'index.html')));
app.listen(PORT, () => console.log(`Ashok IT running on http://localhost:${PORT}`));
