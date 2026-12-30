self.GLOBAL = { isWindow:()=>true, isWorker:()=>false, isShadowRealm:()=>false };
setup({explicit_done:true, output:false});
var __results = [], __finished = false, __status = null;
add_result_callback(function(t) { __results.push([t.status,t.name,t.message]); });
add_completion_callback(function(t,status) { __status = [status.status,status.message]; __finished=true; });
