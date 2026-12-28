import React from 'react';
import {createRoot} from 'react-dom/client';
import {StoreWizard, StoreHero, BoardRoomPhone, saveMonthGoal} from '../../src/Manager.jsx';
const params=new URLSearchParams(location.search);
const store={id:'fictional',name:'Fictional',goal:{pct:100,byMonth:{'2027-01':325,...(params.has('filled')?{'2026-12':282}:{})}}};
if(params.has("nojan")) delete store.goal.byMonth["2027-01"];
const config={stores:[store],roles:[],standards:{}};
const props={store,config,data:{months:{},roster:[]},session:{name:'Fixture'},canSetGoal:true,onSaveConfig:(draft,audit)=>{window.saved={draft,audit}},onGoTab:()=>{},onFilter:()=>{},onFocus:()=>{},onSetRestriction:()=>{},onCoach:()=>{}};
window.testHeld=()=>saveMonthGoal({config,store,month:'2026-12',draft:params.has('baseline')?'290':{text:'290',month:'2026-12'},onSaveConfig:props.onSaveConfig,confirm:()=>new Promise(r=>{window.release=r})});
const Screen=params.has('hero')?StoreHero:params.has('compact')?BoardRoomPhone:StoreWizard;
const root=createRoot(document.getElementById('root'));
function render(){root.render(<Screen {...props} onCancel={()=>{}} onSave={draft=>{window.saved=draft}}/>);}
render();
window.refreshGoalMap=()=>{config.stores=[{...store,goal:{...store.goal,byMonth:{...store.goal.byMonth,"2027-01":350}}}];render()};
