const { test } = require("node:test");
const assert = require("node:assert/strict");
const { publicPolicy, publicPresence, canContactStudent } = require("../src/features/profiles/profilePrivacy");
const user = privacy => ({ id: "student", role: "STUDENT", accountStatus: "ACTIVE", profile: { isPublic: true, data: { settings: { privacy } } } });
test("indexing and contact policy never bypass publication, activity or student role", async () => {
  assert.equal(publicPolicy(user({searchEngines:true})).searchIndexable,true);
  for (const value of [null,{...user({searchEngines:true}),accountStatus:"SUSPENDED"},{...user({}),profile:{isPublic:false}}]) {
    assert.equal(publicPolicy(value).searchIndexable,false); assert.equal(publicPolicy(value).allowClientMessages,false);
  }
  let target=user({clientMessages:false});
  const prisma={user:{findUnique:async()=>target}};
  const client={id:"client",role:"CLIENT",accountStatus:"ACTIVE"};
  assert.equal(await canContactStudent(prisma,client,"student"),false);
  target=user({clientMessages:true}); assert.equal(await canContactStudent(prisma,client,"student"),true);
  assert.equal(await canContactStudent(prisma,{...client,role:"STUDENT"},"student"),false);
  assert.equal(await canContactStudent(prisma,{...client,accountStatus:"SUSPENDED"},"student"),false);
});
test("hidden activity is never queried or returned; opted-in presence uses actual session activity", async () => {
  const seen=new Date("2026-12-18T10:00:00Z"); const calls=[];
  const prisma={session:{aggregate:async query=>{calls.push(query);return {_max:{lastSeenAt:seen}};}}};
  assert.deepEqual(await publicPresence(prisma,user({showOnline:false,showLastActive:false})),{}); assert.equal(calls.length,0);
  assert.deepEqual(await publicPresence(prisma,user({showOnline:true,showLastActive:true}),seen),{online:true,lastActiveAt:seen.toISOString()});
  assert.equal(calls[0].where.revokedAt,null); assert.equal(calls[0].where.userId,"student");
  assert.ok(calls[0].where.expiresAt.gt instanceof Date);
  assert.equal(calls[1].where.userId,"student");
});
