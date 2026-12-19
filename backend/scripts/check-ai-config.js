const path = require("node:path");
require("dotenv").config({path:path.resolve(__dirname,"../.env"),quiet:true});
const {createGrokProvider}=require("../src/modules/assistant/grok");
async function main(){
  const provider=createGrokProvider();
  console.log(JSON.stringify({provider:process.env.AI_PROVIDER==="grok"?"grok":"canned",configured:provider.configured,keyPresent:!!process.env.XAI_API_KEY,modelPresent:!!process.env.XAI_MODEL}));
  if(!provider.configured){console.error("Set AI_PROVIDER=grok, XAI_API_KEY and XAI_MODEL in backend/.env. No request was sent.");process.exitCode=1;return;}
  if(process.argv.includes("--live")){
    await provider.generate("Reply briefly to this fictional integration test.",[{role:"user",content:"Say hello to a fictional MIU Freelance test user."}]);
    console.log("Grok live text request succeeded. No credentials or response content were logged.");
  }
}
main().catch(()=>{console.error("Grok live check failed. Verify key permissions, credits and the model ID. No secret was logged.");process.exitCode=1;});
