// Explicit shell source is sent through stdin; generic commands use util.run.
import {spawn} from 'node:child_process';
import {collect} from './util.mjs';
export const shell = (source, {cwd, env, ...options} = {}) =>
  collect(spawn('/bin/sh',['-es'],{cwd,env,detached:true,stdio:['pipe','pipe','pipe']}), {...options,input:source});
