const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
function setup(){const window={studentService:{getAllStudents:async()=>[{id:'a',registration:'001',name:'Aluno',grade:'1',turma:'A',active:true},{id:'b',registration:'002',name:'Outro',grade:'1',turma:'A',active:true}]}};vm.runInNewContext(fs.readFileSync('js/dashboard.js','utf8'),{window,console,navigator:{onLine:false}});return window.dashboardController;}
test('executive report preserves distinct students, repeated entries, meals and original denominator',async()=>{const d=setup();d.currentPeriod='month';d._fetchPeriodRecords=async table=>table==='school_entries'?[{student_id:'a',entry_date:'2026-12-01',entry_time:'2026-12-01T10:00:00Z'},{student_id:'a',entry_date:'2026-12-02',entry_time:'2026-12-02T10:00:00Z'}]:[{student_id:'a',student_registration:'001',date:'2026-12-01',timestamp:'2026-12-01T15:00:00Z'}];const r=await d.collectExecutiveReport();const m=Object.fromEntries(r.metrics);assert.equal(m['Alunos com entrada no período'],1);assert.equal(m['Entradas registradas'],2);assert.equal(m['Almoços registrados'],1);assert.equal(m['Adesão: almoços / entradas (%)'],50);assert.equal(m['Alunos sem entrada no período'],1);assert.equal(r.detail.length,3);assert.equal(r.detail[0][0],'001');assert.equal(r.groups[0][3],2);assert.match(r.note,/somente na consulta diária/);assert.ok(!d.executiveHTML(r).includes('Outro'));});
test('empty report has finite zero metrics and no nominal rows',async()=>{const d=setup();d._fetchPeriodRecords=async()=>[];const r=await d.collectExecutiveReport();assert.equal(Object.fromEntries(r.metrics)['Adesão: almoços / entradas (%)'],0);assert.equal(r.detail.length,2);});

test('panel PDF and Excel reuse exactly the selected report for today week and month', async()=>{
 for(const period of ['today','week','month']){
  let pdf='',blob;const panel={};const window={authManager:{isAdmin:()=>true},open:()=>({document:{write:s=>pdf=s,close(){}},requestAnimationFrame(){}})};
  const document={getElementById:()=>panel,createElement:()=>({click(){}})};
  class CaptureBlob{constructor(parts){this.text=parts.join('');blob=this;}}
  vm.runInNewContext(fs.readFileSync('js/dashboard.js','utf8'),{window,document,console,navigator:{onLine:false},Blob:CaptureBlob,URL:{createObjectURL:()=> 'blob:test',revokeObjectURL(){}},setTimeout(){}});
  const d=window.dashboardController;d.currentPeriod=period;let reads=0;
  const r={period,label:period,start:'2026-12-01',end:'2026-12-11',slug:period,generatedAt:'test-time',metrics:[['Entradas registradas',37],['Adesão (%)',45.9]],groups:[['1 A',10,9,37,17,45.9]],detail:[['001','Nome & teste']],note:'nota'};
  d.collectExecutiveReport=async()=>{reads++;return r;};
  await d.showExecutiveReport();await d.exportExecutivePDF();await d.exportExecutiveExcel();
  assert.equal(reads,1);assert.ok(pdf.includes(panel.innerHTML));
  for(const value of ['37','45.9','2026-12-01','2026-12-11',period,'test-time']){assert.ok(panel.innerHTML.includes(value));assert.ok(blob.text.includes(value));}
  assert.ok(blob.text.includes('Nome &amp; teste'));assert.ok(blob.text.includes('>001</Data>'));assert.ok(!panel.innerHTML.includes('Nome &amp; teste'));
  d.currentPeriod='other';d.collectExecutiveReport=async()=>{throw Error('failed')};pdf='';blob=null;
  await d.exportExecutivePDF();await d.exportExecutiveExcel();assert.equal(pdf,'');assert.equal(blob,null);
 }
});
