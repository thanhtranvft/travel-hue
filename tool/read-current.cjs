const fs=require('fs');
for(const [p,s,n] of [['tests/online.test.js',0,109],['src/core/world/MonsterController.js',748,35]])console.log(p,fs.readFileSync(p,'utf8').split('\n').slice(s,s+n).join('\n'));
