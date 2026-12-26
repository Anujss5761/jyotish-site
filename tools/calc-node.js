// Loads the kundli maths of public/js/calc.js in Node, for tests and calibration
const fs=require('fs'),path=require('path');
global.Astronomy=require('astronomy-engine');
const src=fs.readFileSync(path.join(__dirname,'../public/js/calc.js'),'utf8').split('\n');
const want=l=>/^const (SIGNS|SL|DL|P|EX|OWN)=|^const \$=id|^const eclJ|^function trueNode|^ const v=\{x|^ return norm\(Math.atan2\(hx/.test(l);
let code='',take=false;
for(const l of src){
  if(/^function calc\(|^function dasha\(/.test(l))take=true;
  if(take||want(l))code+=l+'\n';
  if(take&&l==='}')take=false;
  if(/^const ants=/.test(l))code+=l+'\n';
}
code=code.replace('const $=id=>document.getElementById(id),','const $=id=>null,');
const ndSel={value:'true'};
module.exports=new Function('ndSel',code+';return {calc,dasha,ants,SIGNS,DL,DY,setNode:v=>ndSel.value=v};')(ndSel);
