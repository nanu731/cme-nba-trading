"""Publish only Courtline's reviewed static bundle through the Cloudflare API MCP."""
import base64
import json
import subprocess
import sys
import time
from pathlib import Path


ROOT = Path(__file__).resolve().parents[1]
MIME = {".html":"text/html; charset=utf-8", ".css":"text/css; charset=utf-8",
        ".json":"application/json", ".mjs":"text/javascript; charset=utf-8", ".svg":"image/svg+xml"}


def assets(folder):
    from run_daily import PUBLIC
    expected=set(PUBLIC)|{"daily.json","checks.json"}
    if {p.name for p in folder.iterdir()}!=expected or any(p.is_symlink() for p in folder.iterdir()):
        raise ValueError("Require the exact public site bundle")
    # Pages uses the hash of base64 bytes plus the extension. The installed
    # Wrangler bundle already includes Cloudflare's blake3-wasm dependency.
    program="""const b=require("blake3-wasm"), fs=require("fs");
    const rows=JSON.parse(fs.readFileSync(0,"utf8"))
    console.log(JSON.stringify(rows.map(([ext,body])=>
      b.hash(Buffer.from(body+ext)).toString("hex").slice(0,32))))"""
    files=sorted(folder/name for name in expected if name!="_headers")
    data=[[p.suffix[1:],base64.b64encode(p.read_bytes()).decode()] for p in files]
    keys=json.loads(subprocess.check_output(["node","-e",program],input=json.dumps(data),
                                            text=True,cwd=ROOT,timeout=20))
    manifest={"/"+p.name:key for p,key in zip(files,keys,strict=True)}
    blobs={key:dict(key=key,value=item[1],base64=True,metadata=dict(contentType=MIME[p.suffix]))
           for key,item,p in zip(keys,data,files,strict=True)}
    return manifest,blobs


def send(proc,message):
    proc.stdin.write(json.dumps(message)+"\n")
    proc.stdin.flush()


def rpc(proc,method,params):
    send(proc,dict(method=method,id=method,params=params))
    for line in proc.stdout:
        message=json.loads(line)
        if message.get("id")==method:
            if "error" in message:
                raise RuntimeError("Cloudflare MCP client error at "+method)
            return message["result"]
        if "method" in message and "id" in message:
            raise RuntimeError("Cloudflare MCP requires user interaction")
    raise RuntimeError("Cloudflare MCP client closed")


def confirm(execute,identifier):
    # An accepted upload can still fail before the site goes live.
    for _ in range(12):
        stage=execute("""
          const result=check(await cloudflare.request({method:"GET",path:root+"/deployments/"+data}));
          return result.latest_stage;
        """,identifier)
        if stage["name"]=="deploy" and stage["status"]=="success":
            return
        if stage["status"] in ("failure","canceled"):
            raise RuntimeError("Pages deployment failed")
        time.sleep(2)
    raise RuntimeError("Pages deployment still pending")


def deploy(folder,codex):
    manifest,blobs=assets(folder)
    # A temporary client session is enough to call the named MCP server.
    # No model turns. The upload token stays inside the Cloudflare execution.
    proc=subprocess.Popen([codex,"app-server","--listen","stdio://"],text=True,
                          stdin=subprocess.PIPE,stdout=subprocess.PIPE,stderr=subprocess.DEVNULL)
    try:
        rpc(proc,"initialize",dict(clientInfo=dict(name="courtline_pages",title="Courtline Pages",version="1.0")))
        send(proc,dict(method="initialized"))
        thread=rpc(proc,"thread/start",dict(ephemeral=True,cwd=str(ROOT)))["thread"]["id"]

        def execute(action,payload):
            code="""async () => {
              const root="/accounts/"+accountId+"/pages/projects/cme-nba-trading";
              const data="""+json.dumps(payload,separators=(",",":"))+""";
              const check=r=>{if(!r.success) throw new Error("Pages request failed");return r.result};
              const assets=async(path,body)=>{
                const {jwt}=check(await cloudflare.request({method:"GET",path:root+"/upload-token"}));
                return check(await cloudflare.request({method:"POST",path:"/pages/assets/"+path,
                  headers:{Authorization:"Bearer "+jwt},body}));
              };
            """+action+"}"
            response=rpc(proc,"mcpServer/tool/call",dict(threadId=thread,server="cloudflare",
                         tool="execute",arguments=dict(code=code)))
            if response.get("isError"):
                raise RuntimeError("Cloudflare MCP execution failed")
            return json.loads(response["content"][0]["text"])

        missing=execute('return await assets("check-missing",{hashes:data})',list(blobs))
        if not isinstance(missing,list) or not set(missing)<=blobs.keys():
            raise ValueError("Unexpected missing assets")
        if missing:
            execute('await assets("upload",data);return {ok:true}',[blobs[k] for k in missing])
        result=execute("""
          await assets("upsert-hashes",{hashes:Object.values(data.manifest)});
          if ((await assets("check-missing",{hashes:Object.values(data.manifest)})).length)
            throw new Error("Missing upload");
          const form=new FormData();
          form.set("manifest",JSON.stringify(data.manifest));
          form.set("branch","main");
          form.set("_headers",new Blob([data.headers],{type:"text/plain"}),"_headers");
          // Route only public research snapshots. All UI assets remain static.
          const domain=check(await cloudflare.request({method:"GET",path:"/accounts/"+accountId+"/workers/subdomain"})).subdomain;
          const origin="https://courtline-nba-daily."+domain+".workers.dev";
          const include=["/daily.json","/checks.json","/trend.json","/status.json","/trial.json"];
          const routes=JSON.stringify({version:1,include,exclude:[]});
          const src=`export default {async fetch(request,env){
            const path=new URL(request.url).pathname;
            if(!${JSON.stringify(include)}.includes(path))return env.ASSETS.fetch(request);
            if(!["GET","HEAD"].includes(request.method))return new Response(null,{status:405});
            const data=await fetch(${JSON.stringify(origin)}+path,{redirect:"manual"});
            return new Response(request.method==="HEAD"?null:data.body,{status:data.status,
              headers:{"Content-Type":"application/json","Cache-Control":"no-cache",
                "Content-Security-Policy":"default-src 'none'","X-Content-Type-Options":"nosniff",
                "X-Courtline-Source":"worker"}});
          }}`;
          const worker=new FormData();
          worker.set("metadata",JSON.stringify({main_module:"desk.js"}));
          worker.set("desk.js",new Blob([src],{type:"application/javascript+module"}),"desk.js");
          form.set("_worker.bundle",await new Response(worker).blob(),"_worker.bundle");
          form.set("_routes.json",new Blob([routes],{type:"application/json"}),"_routes.json");
          const deployment=check(await cloudflare.request({method:"POST",path:root+"/deployments",body:form}));
          return {url:deployment.url,environment:deployment.environment,id:deployment.id};
        """,dict(manifest=manifest,headers=(folder/"_headers").read_text()))
        if result.get("environment")!="production" or not result.get("url"):
            raise RuntimeError("Missing production deployment confirmation")
        confirm(execute,result["id"])
        print("Cloudflare MCP production deployment",result["url"],flush=True)
    finally:
        proc.terminate()
        try:
            proc.wait(timeout=5)
        except subprocess.TimeoutExpired:
            proc.kill()
            proc.wait()


if __name__=="__main__":
    deploy(Path(sys.argv[1]),sys.argv[2])
