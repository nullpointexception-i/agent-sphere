import os,re,sys,io
sys.stdout=io.TextIOWrapper(sys.stdout.buffer,encoding="utf-8")
r=r"D:\18001\code\as\02-code\agent-sphere\agent-sphere"
want={"ContextPreparer","CompactionService","CompactionPromptConstant","LlmContextValidator","ContextCompositionServiceImpl","AgentRouterScheduler","GroupRouterScheduler","WorkerScheduler","WorkerDispatchCommand","AgentRouterPrompt","GroupRouterPrompt","TraceIdFilter","ControllerLogAspect","TenantContext","TenantScopeHolder","AuditLogAspect","PermissionAspect","TenantUtil","ApplicationController","SessionRunCoordinator"}
res=[]
for d,_,fs in os.walk(r):
  if "target" in d or "test" in d: continue
  for f in fs:
    if f[:-5] in want: res.append(os.path.join(d,f))
for p in sorted(res):
  t=open(p,encoding="utf-8").read().splitlines()
  print("=== "+os.path.basename(p)+" "+str(len(t))+"L")
  print("\n".join(l.rstrip() for l in t if l.strip().startswith(("/**","*","@","public","class","interface","record","enum")))[:2500])
  print()
