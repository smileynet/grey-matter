// Read-only check of this staged candidate, including the files GitHub built.
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {dirname,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {readStagedTktCandidate} from '../../../../scripts/release-staging.mjs';
import {githubActionsReadApi} from '../../../../scripts/release-ci-artifacts.mjs';
const repo=resolve(dirname(fileURLToPath(import.meta.url)),'../../../..'),reviewSha=process.argv[2];
if(!/^[a-f0-9]{40}$/.test(reviewSha??''))throw Error('Supply the full 40-character review commit');
const base='docs/agents/releases/20261225',indexFile=base+'/index.json';
const git=(...args)=>execFileSync('git',['-C',repo,...args],{env:{...process.env,GIT_NO_REPLACE_OBJECTS:'1'},maxBuffer:32*1024*1024});
const hash=(bytes)=>createHash('sha256').update(bytes).digest('hex');
const inventory=JSON.parse(git('show',`${reviewSha}:${base}/inventory.json`));
const listed=git('ls-tree','-r','--name-only',reviewSha,'--',base).toString().trim().split('\n').filter((file)=>file!==base+'/inventory.json');
if(JSON.stringify(listed.sort())!==JSON.stringify(inventory.files.map((item)=>item.file).sort()))throw Error('Inventory does not list exactly the committed files');
for(const item of inventory.files){
 if(!/^100(?:644|755) blob /.test(git('ls-tree',reviewSha,'--',item.file).toString()))throw Error(`Not a regular file: ${item.file}`);
 const bytes=git('show',`${reviewSha}:${item.file}`);
 if(bytes.length!==item.size||hash(bytes)!==item.sha256||hash(readFileSync(resolve(repo,item.file)))!==item.sha256)throw Error(`File differs: ${item.file}`);
}
const candidate=await readStagedTktCandidate({reviewRepo:repo,reviewSha,indexFile,artifacts:resolve(repo,base,'tkt/artifacts'),evidence:resolve(repo,base,'tkt/evidence'),api:githubActionsReadApi()});
console.log(JSON.stringify({schema:1,status:'pass',reviewSha,files:inventory.files.length,candidateSha:candidate.candidateSha,version:candidate.version,assets:candidate.assets.map(({name,size,sha256})=>({name,size,sha256})),gates:candidate.gates,publicationPerformed:false},null,2));
