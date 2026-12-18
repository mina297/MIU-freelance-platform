// Fixed operational events only. Never accept provider errors, request bodies,
// recipient addresses, reset tokens or credentials as logging payloads.
function reportRecoveryEvent(code) {
  if (["RECOVERY_DELIVERY_FAILED", "RECOVERY_DISPATCH_FAILED"].includes(code))
    console.error(JSON.stringify({ event: code, at: new Date().toISOString() }));
}
module.exports = { reportRecoveryEvent };
