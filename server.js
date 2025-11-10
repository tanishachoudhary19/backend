const express = require('express');
const bodyParser = require('body-parser');
const session = require('express-session');
const dotenv = require('dotenv');
const { connect } = require('./db');
const { Member } = require('./models/member2');

dotenv.config();

const app = express();
app.set('view engine', 'ejs');
app.use(bodyParser.urlencoded({ extended: false }));
app.use(bodyParser.json());
app.use(session({ secret: process.env.SESSION_SECRET || 'devsecret', resave: false, saveUninitialized: false }));

async function main() {
  await connect();

  app.get('/', (req, res) => res.redirect('/join'));

  app.get('/join', (req, res) => {
    res.render('join', { error: null, values: {} });
  });

  app.post('/join', async (req, res) => {
    try {
      const { name, email, mobile, password, sponsor_code, position } = req.body;
      if (!name || !email) return res.render('join', { error: 'Name and Email are required', values: req.body });
      const member = await Member.joinNewMember({ name, email, mobile, password, sponsor_code, position });
      res.render('join_success', { member });
    } catch (err) {
      res.render('join', { error: err.message || String(err), values: req.body });
    }
  });

  app.get('/login', (req, res) => res.render('login', { error: null }));

  app.post('/login', async (req, res) => {
    const { email, password } = req.body;
    const m = await Member.findOne({ email });
    if (!m || !m.password_hash) return res.render('login', { error: 'Invalid credentials' });
    const ok = await require('bcrypt').compare(password, m.password_hash);
    if (!ok) return res.render('login', { error: 'Invalid credentials' });
    req.session.member_code = m.member_code;
    res.redirect('/profile');
  });

  function requireAuth(req, res, next) {
    if (!req.session.member_code) return res.redirect('/login');
    next();
  }

  app.get('/profile', requireAuth, async (req, res) => {
    const m = await Member.findOne({ member_code: req.session.member_code });
    if (!m) return res.redirect('/login');
    res.render('profile', { member: m });
  });

  app.get('/downline', requireAuth, async (req, res) => {
    const m = await Member.findOne({ member_code: req.session.member_code });
    if (!m) return res.redirect('/login');
    // Fetch immediate children
    const left = m.left_member_code ? await Member.findOne({ member_code: m.left_member_code }) : null;
    const right = m.right_member_code ? await Member.findOne({ member_code: m.right_member_code }) : null;
    res.render('downline', { member: m, left, right });
  });

  const port = process.env.PORT || 3000;
  app.listen(port, () => console.log('Server listening on', port));
}

main().catch(err => {
  console.error(err);
  process.exit(1);
});
