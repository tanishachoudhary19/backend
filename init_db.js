const { connect, mongoose } = require('./db');

async function init() {
  await connect();

  const CounterSchema = new mongoose.Schema({ _id: String, seq: Number });
  const Counter = mongoose.models.Counter || mongoose.model('Counter', CounterSchema);

  const existing = await Counter.findById('member_code');
  if (!existing) {
    await Counter.create({ _id: 'member_code', seq: 1 });
    console.log('Created member_code counter starting at 1');
  } else {
    console.log('Counter exists with seq =', existing.seq);
  }

  console.log('DB initialized for MongoDB.');
  process.exit(0);
}

init().catch(err => {
  console.error(err);
  process.exit(1);
});
