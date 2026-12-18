import test from "node:test";
import assert from "node:assert/strict";
import { setImmediate } from "node:timers";
import { createAccountPreferences } from "../features/profiles/utils/accountPreferences.js";
const tick = () => new Promise(resolve => setImmediate(resolve));
const deferred = () => { let resolve, reject; const promise = new Promise((a,b) => { resolve=a; reject=b; }); return { promise, resolve, reject }; };

test("existing client controls restore server preferences and save changes immediately", async () => {
  const calls=[], views=[];
  const controls = createAccountPreferences({ apply: v => views.push(v), load: async () => ({ id: "client", data: { preferences: { language: "ar", appearance: "dark" } } }), save: async patch => { calls.push(patch); return { language: "en", appearance: "dark", ...patch }; } });
  controls.connect("client"); await tick();
  assert.deepEqual(controls.getValues(), { language: "ar", appearance: "dark" });
  const pending = controls.change({ language: "en" });
  assert.equal(views.at(-1).language, "en"); await pending;
  assert.deepEqual(calls, [{ language: "en" }]);
  controls.connect(null); await controls.change({ appearance: "light" });
  assert.equal(calls.length, 1, "visitors retain local controls without account writes");
});

test("failed preference change rolls back and Retry resubmits the same intent", async () => {
  let unavailable=true;
  const controls=createAccountPreferences({ load: async () => ({ id:"client", data:{ preferences:{language:"en",appearance:"light"} } }), save: async patch => { if(unavailable) throw new Error("Try again"); return patch; } });
  controls.connect("client"); await tick();
  await controls.change({ appearance:"dark" });
  assert.equal(controls.getValues().appearance,"light"); assert.equal(controls.getSnapshot().error,"Try again");
  unavailable=false; await controls.retry();
  assert.equal(controls.getValues().appearance,"dark"); assert.equal(controls.getSnapshot().error,null);
});

test("a late hydration result cannot undo a newer click and account switches discard pending writes", async () => {
  const loading=deferred(), saving=deferred();
  const controls=createAccountPreferences({ load: () => loading.promise, save: () => saving.promise });
  controls.connect("first"); const pending=controls.change({language:"ar"});
  loading.resolve({id:"first", data:{preferences:{language:"en",appearance:"light"}}}); await tick();
  assert.equal(controls.getValues().language,"ar");
  controls.connect(null); saving.resolve({language:"ar",appearance:"light"});
  assert.equal((await pending).cancelled,true); assert.equal(controls.getSnapshot().error,null);
});

test("student settings previews and confirmed saves do not duplicate global-control requests", async () => {
  let requests=0;
  const controls=createAccountPreferences({ load: async () => ({id:"student",data:{}}), save: async patch => { requests++; return patch; } });
  controls.connect("student"); await tick();
  controls.preview({appearance:"dark"}); controls.accept({appearance:"dark",language:"en"});
  assert.equal(requests,0);
  await controls.change({appearance:"light"}); assert.equal(requests,1);
  assert.equal((await controls.change({language:"invalid"})).ok,false);
  assert.equal(requests,1);
});
