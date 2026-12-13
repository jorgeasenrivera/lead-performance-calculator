// Project only a server-authorized report for the signed-in associate.
// No demo metrics, no store-wide/public-board fallback.
const fields=[['bhVideoPct','BH Lead'],['engagedVideoPct','Engaged'],['apptVideoDayPct','Appointment']];
const point=(value)=>Math.round(value*10)/10;
const percent=(value)=>value===null?'Not reported':value+'%';
const range=(n,max)=>typeof n==='number'&&Number.isFinite(n)&&n>=0&&n<=max;
export function closingVideoDisplay(context,report){
 const valid=typeof context?.storeId==='string'&&context.storeId&&
  typeof context?.associateId==='string'&&context.associateId&&
  /^\d{4}-(0[1-9]|1[0-2])$/.test(context.month)&&report&&
  context.storeId===report.storeId&&context.associateId===report.associateId&&context.month===report.month;
 return fields.map(([key,label])=>{
  const v=valid?report.rates?.[key]:null;
  const g=valid?report.goals?.[key]:null;
  const rate=range(v,1)?point(v*100):null,goal=range(g,100)?point(g):null;
  const status=rate===null?'Not reported':goal===null?'Goal not set':v < g / 100 ? 'Below goal' : v === g / 100 ? 'At goal' : 'Above goal';
  return {key,label,rate,goal,status,percent:percent(rate)};
 });
}

// Keep this independent of the chart array, which drives channel-only trends.
export const canOpenClosingDetail = (closing, video) =>
 closing.length > 0 || video.some(({rate}) => rate !== null);
