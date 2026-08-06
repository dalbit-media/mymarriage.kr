import nextEnv from "@next/env";
import { spawn } from "node:child_process";
import path from "node:path";
import process from "node:process";
import { fileURLToPath } from "node:url";

const command = process.argv[2];
if(command!=="dev"&&command!=="start"){
  console.error("Usage: node scripts/run-next.mjs <dev|start>");
  process.exit(1);
}

const projectDirectory=path.resolve(path.dirname(fileURLToPath(import.meta.url)),"..");
nextEnv.loadEnvConfig(projectDirectory,command==="dev");
const port=process.env.PORT?.trim()||"3003";
if(!/^\d+$/.test(port)||Number(port)<1||Number(port)>65535){
  console.error(`Invalid PORT: ${port}`);
  process.exit(1);
}

const nextBinary=path.join(projectDirectory,"node_modules","next","dist","bin","next");
const child=spawn(process.execPath,[nextBinary,command,"--port",port],{
  cwd:projectDirectory,
  env:process.env,
  stdio:"inherit",
});
child.on("exit",code=>process.exit(code??1));
