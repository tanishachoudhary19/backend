const { mongoose } = require('../db');
const bcrypt = require('bcrypt');

const MemberSchema = new mongoose.Schema({
  member_code: { type: String, unique: true, index: true },
  name: { type: String, required: true },
  email: { type: String, required: true, unique: true },
  mobile: { type: String },
  password_hash: { type: String },
  sponsor_code: { type: String, index: true },
  left_member_code: { type: String, default: null },
  right_member_code: { type: String, default: null },
  left_count: { type: Number, default: 0 },
  right_count: { type: Number, default: 0 },
  created_at: { type: Date, default: Date.now }
});

const CounterSchema = new mongoose.Schema({ _id: String, seq: Number });
const Counter = mongoose.models.Counter || mongoose.model('Counter', CounterSchema);

async function getNextSequence(name) {
  const doc = await Counter.findOneAndUpdate(
    { _id: name },
    { $inc: { seq: 1 } },
    { new: true, upsert: true }
  );
  return doc.seq;
}

async function generateMemberCode() {
  const n = await getNextSequence('member_code');
  return `M-${1000 + n}`;
}

MemberSchema.statics.joinNewMember = async function ({ name, email, mobile, password, sponsor_code, position }) {
  const Model = this;

  let node = null;
  if (!sponsor_code) {
    const existing = await Model.countDocuments();
    if (existing > 0) throw new Error('Sponsor Code is required');
  } else {
    const sponsor = await Model.findOne({ member_code: sponsor_code });
    if (!sponsor) throw new Error('Invalid Sponsor Code');

    const side = position === 'right' ? 'right' : 'left';
    node = sponsor;
    while (node && node[`${side}_member_code`]) {
      const child = await Model.findOne({ member_code: node[`${side}_member_code`] });
      if (!child) break;
      node = child;
    }
  }

  const member_code = await generateMemberCode();
  const password_hash = password ? await bcrypt.hash(password, 10) : undefined;

  const newMember = new Model({ member_code, name, email, mobile, password_hash, sponsor_code: node ? node.member_code : null });
  await newMember.save();

  if (node) {
    const sideKey = position === 'right' ? 'right_member_code' : 'left_member_code';
    node[sideKey] = member_code;
    await node.save();

    let childCode = member_code;
    let parent = await Model.findOne({ member_code: node.member_code });
    while (parent) {
      if (parent.left_member_code === childCode) parent.left_count = (parent.left_count || 0) + 1;
      else if (parent.right_member_code === childCode) parent.right_count = (parent.right_count || 0) + 1;
      else {
        let probe = parent;
        let foundOnLeft = false;
        while (probe && probe.left_member_code) {
          if (probe.left_member_code === childCode) { foundOnLeft = true; break; }
          probe = await Model.findOne({ member_code: probe.left_member_code });
        }
        if (foundOnLeft) parent.left_count = (parent.left_count || 0) + 1;
        else parent.right_count = (parent.right_count || 0) + 1;
      }
      await parent.save();
      childCode = parent.member_code;
      parent = await Model.findOne({ member_code: parent.sponsor_code });
    }
  }

  return newMember;
};

const Member = mongoose.models.Member || mongoose.model('Member', MemberSchema);

module.exports = { Member };
