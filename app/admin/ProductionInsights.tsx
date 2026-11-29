'use client'

import {useMemo,useState} from 'react'
import {bilingualIngredient,formatAlertQuantity} from '@/lib/biscuit-data'
import {ingredientWindow,type ProductionInsights,type PlannedIngredient} from '@/lib/production-insights'

type Lang='en'|'zh'
// High-contrast colours, instead of similar shades of brown.
const palette=['#2563eb','#ea580c','#16a34a','#9333ea','#dc2626','#0891b2','#b45309','#be185d','#4f46e5','#0f766e','#7c2d12','#475569']
const number=(n:number)=>Number(n.toFixed(3)).toLocaleString()

export function ProductionDashboardPanel({data,language,onPlan}:{
 data:ProductionInsights;language:Lang;onPlan:()=>void
}){
 const [chartOpen,setChartOpen]=useState(true)
 const [selected,setSelected]=useState<string|null>(null)
 const chart=data.recipes.filter(p=>p.totalBaked>0).sort((a,b)=>b.totalBaked-a.totalBaked)
 const sum=chart.reduce((n,p)=>n+p.totalBaked,0)
 let pos=0
 const segments=chart.map((p,i)=>{
  const start=pos;pos+=p.totalBaked/sum*100
  return `${palette[i%palette.length]} ${start}% ${Math.max(start,pos-0.65)}%, #fffdf9 ${Math.max(start,pos-0.65)}% ${pos}%`
 })
 const focus=chart.find(p=>p.recipe.id===selected)
 const urgent=data.ingredients.filter(i=>i.shortage>0).sort((a,b)=>
  Date.parse(a.firstAffectedOrder?.date??'9999-12-31')-Date.parse(b.firstAffectedOrder?.date??'9999-12-31'))
 return <section className="mb-6 rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-4 sm:p-6">
  <div className="flex flex-wrap items-center justify-between gap-3">
   <div><h2 className="font-serif text-xl font-bold">{language==='zh'?'饼干制作总览':'Biscuit production overview'}</h2>
    <p className="mt-1 text-sm text-[#726759]">{language==='zh'?'查看已制作、现有成品和还需要制作的饼干。':'See what you have made, what is ready, and what still needs baking.'}</p>
   </div>
   <button type="button" onClick={()=>setChartOpen(v=>!v)} className="rounded-lg border border-[#bfa894] px-3 py-2 text-xs font-semibold text-[#815c43]">{chartOpen?(language==='zh'?'隐藏图表':'Hide chart'):(language==='zh'?'查看饼干分布图':'View production chart')}</button>
  </div>
  <div className="mt-4 grid grid-cols-2 gap-3 md:grid-cols-4">
   {[
    [language==='zh'?'累计已烘焙':'Total baked',data.totalBaked],
    [language==='zh'?'当前可用成品':'Available baked',data.availableBakedCans],
    [language==='zh'?'未完成订单需求':'Outstanding demand',data.totalOrderedCans],
    [language==='zh'?'仍需制作':'Still to bake',data.totalRemainingCans]
   ].map(([name,value])=><div key={String(name)} className="rounded-xl border border-[#eaded3] bg-[#f7f2ec] p-4">
    <div className="text-sm font-medium text-[#6f6156]">{name}</div><div className="mt-2 font-serif text-3xl font-bold">{number(Number(value))}</div>
    <span className="text-xs text-[#817365]">{language==='zh'?'罐':'cans'}</span>
   </div>)}
  </div>
  {chartOpen&&<div className="mt-5 border-t border-[#eee5db] pt-5">
   <h3 className="mb-1 text-base font-bold">{language==='zh'?'各类饼干累计制作量':'Cans baked by biscuit type'}</h3><p className="mb-5 text-sm text-[#726759]">{language==='zh'?'每种颜色代表一种饼干。点击右边的饼干名称，可查看该品种。':'Each colour represents one biscuit. Select a biscuit on the right to inspect its quantity.'}</p>
   {chart.length===0?<p className="text-sm text-[#81766d]">{language==='zh'?'尚无烘焙记录。':'No baking events recorded yet.'}</p>:
   <div className="flex flex-col items-center gap-6 lg:flex-row lg:items-start">
    <div role="img" aria-label={language==='zh'?'饼干制作比例圆饼图':'Proportion of total baked cans by biscuit type'} className="relative size-52 shrink-0 rounded-full ring-2 ring-[#e7dacc] ring-offset-4" style={{background:`conic-gradient(${segments.join(',')})`}}>
     <div className="absolute inset-[30%] flex items-center justify-center rounded-full bg-[#fffdf9] p-2 text-center">
      <div><p className="text-xs font-medium text-[#716558]">{focus?focus.recipe.name:(language==='zh'?'总制作':'Total baked')}</p><p className="font-serif text-2xl font-bold">{number(focus?focus.totalBaked:sum)}</p></div>
     </div>
    </div>
    <div className="grid w-full flex-1 gap-3 sm:grid-cols-2">
    {chart.map((p,i)=><button key={p.recipe.id} type="button" onClick={()=>setSelected(x=>x===p.recipe.id?null:p.recipe.id)}
     className={`flex items-center justify-between gap-3 rounded-xl border p-3 text-left text-sm transition-colors hover:bg-[#f7f0e9] focus-visible:outline focus-visible:outline-2 focus-visible:outline-[#2563eb] ${selected===p.recipe.id?'border-[#675141] bg-[#f5eee7]':'border-[#e8ded5]'}`} aria-pressed={selected===p.recipe.id}>
     <span className="flex min-w-0 items-center gap-3"><span className="flex size-7 shrink-0 items-center justify-center rounded-md text-xs font-bold text-white" style={{backgroundColor:palette[i%palette.length]}}>{i+1}</span><span className="break-words font-semibold text-[#372e27]">{p.recipe.name}</span></span>
     <span className="shrink-0 text-right"><b className="block text-[#302720]">{number(p.totalBaked)} {language==='zh'?'罐':'cans'}</b><span className="text-xs text-[#706359]">{(p.totalBaked/sum*100).toFixed(1)}%</span></span>
    </button>)}
    </div>
   </div>}
  </div>}
  <div className="mt-5 border-t border-[#eee5db] pt-4">
   <div className="mb-4 flex flex-wrap justify-between gap-2"><h3 className="text-base font-bold">{language==='zh'?'按饼干类型查看生产进度':'Outstanding production by biscuit'}</h3>
    <button type="button" onClick={onPlan} className="text-xs font-semibold text-[#8e5e42] underline">{language==='zh'?'准备接下来的3笔订单':'Prepare next 3 orders'}</button></div>
   <div className="space-y-3">{data.recipes.filter(p=>p.orderedCans>0).map(p=><div key={p.recipe.id}>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">{p.recipe.name}</span>
     <span>{language==='zh'?'可用':'Available'} {number(Math.min(p.bakedAvailable,p.orderedCans))} / {number(p.orderedCans)} · <b>{language==='zh'?'还需':'Still needed'} {number(p.remainingCans)}</b></span></div>
    <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#efe4da]"><div className="h-full rounded-full bg-[#91a582]" style={{width:`${p.orderedCans?Math.min(100,p.bakedAvailable/p.orderedCans*100):0}%`}}/></div>
   </div>)}
   {data.recipes.every(p=>p.orderedCans<=0)&&<p className="text-xs text-[#978a7f]">{language==='zh'?'目前没有未完成订单。':'No outstanding orders.'}</p>}</div>
  </div>
  {urgent.length>0&&<div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
   <b>{language==='zh'?'原材料缺货提醒':'Ingredient shortage alert'}:</b> {bilingualIngredient(urgent[0].ingredient.name)} {language==='zh'?'仍缺':'short by'} {formatAlertQuantity(urgent[0].shortage,urgent[0].ingredient.unit)}
   {urgent[0].firstAffectedOrder&&<span> · {language==='zh'?'最早受影响交货日':'Earliest affected due date'}: {urgent[0].firstAffectedOrder.date} ({urgent[0].firstAffectedOrder.id})</span>}
  </div>}
 </section>
}

export function OrderPurchasePlanner({data,language,onReceive,compact=false}:{
 data:ProductionInsights;language:Lang;compact?:boolean;
 onReceive?:(id:string,quantity:number,unit:PlannedIngredient['ingredient']['unit'])=>void
}){
 const [mode,setMode]=useState<'next'|'three'|'all'>('three')
 const {orders,ingredients}=useMemo(()=>ingredientWindow(data,mode),[data,mode])
 const active=ingredients.filter(i=>i.required>0||i.unitMismatch)
 const missing=active.filter(i=>i.shortage>0)
 return <section className="mb-5 rounded-2xl border border-[#ebe3da] bg-white p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-3">
   <div><h2 className="font-serif text-xl font-bold">{language==='zh'?'按订单采购原材料':'Purchase ingredients by order priority'}</h2>
    <p className="mt-2 text-sm leading-relaxed text-[#74675c]">{language==='zh'?'先看最早的3笔订单，只购买近期需要的材料，冰箱不用一次塞满。':'Start with the next 3 orders. Buy what is needed soon without overfilling the fridge.'}</p></div>
   <div className="flex flex-wrap rounded-lg border border-[#e7dace] p-1">
   {([['next',language==='zh'?'下一笔':'Next order'],['three',language==='zh'?'前3笔订单':'First 3 orders'],['all',language==='zh'?'全部订单':'All orders']] as const).map(([key,label])=><button key={key} type="button" onClick={()=>setMode(key)} aria-pressed={mode===key} className={`rounded-md px-3 py-2 text-xs font-semibold ${mode===key?'bg-[#8e5e42] text-white':'text-[#866f5e]'}`}>{label}</button>)}
   </div>
  </div>
  <div className="mt-5 grid gap-3 md:grid-cols-3">
   {orders.map((o,i)=><div key={o.id} className="rounded-xl border border-[#e8dcd0] bg-[#fffdf9] p-4 text-sm"><div className="flex justify-between gap-2"><b>{i+1}. {o.id}</b><span>{o.date}</span></div><p className="mt-1 text-[#817164]">{o.customer}</p></div>)}
   {orders.length===0&&<p className="text-sm text-[#978a7f]">{language==='zh'?'目前没有待处理订单。':'No outstanding orders.'}</p>}
  </div>
  <p className="my-4 text-sm leading-relaxed text-[#74675c]">{language==='zh'?'原材料需求按整批配方计算；已经制作的饼干优先分配给最早的订单。同一批可供应多笔订单，不重复计算。':'Ingredients are calculated in full recipe batches. Existing baked cans cover earliest orders first; batches shared across orders are counted only once.'}</p>
  {active.some(x=>x.unitMismatch)&&<p role="alert" className="mb-3 rounded-lg bg-red-50 p-3 text-xs text-red-800">{language==='zh'?'发现配方和库存的单位不一致，请先修正才能取得完整采购数量。':'Some recipe and inventory units do not match. Correct them before trusting purchase totals.'}</p>}
  <div className="overflow-x-auto"><table className="w-full min-w-[670px] text-left text-sm">
   <thead className="border-b-2 border-[#e7d9cc] bg-[#faf6f0] text-xs font-semibold uppercase tracking-wide text-[#6d5b4b]"><tr><th className="px-2 py-4">{language==='zh'?'原材料':'Ingredient'}</th><th>{language==='zh'?'需求':'Required'}</th><th>{language==='zh'?'库存':'Available'}</th><th>{language==='zh'?'需要购买':'Buy now'}</th><th>{language==='zh'?'最早受影响日期':'Earliest affected due date'}</th>{onReceive&&<th/>}</tr></thead>
   <tbody>{active.map(r=><tr key={r.ingredient.id} className="border-b border-[#e8ded4] align-top even:bg-[#fdfaf6]">
    <td className="py-3"><b>{bilingualIngredient(r.ingredient.name)}</b><div className="mt-1 text-xs text-[#78695c]">{r.orders.length} {language==='zh'?'笔订单需使用':'orders requiring'}</div></td>
    <td className="py-3">{r.unitMismatch?'—':formatAlertQuantity(r.required,r.ingredient.unit)}</td>
    <td className="py-3">{formatAlertQuantity(r.available,r.ingredient.unit)}</td>
    <td className="px-2 py-4 font-bold text-[#a33a22]">{r.unitMismatch?'—':formatAlertQuantity(r.shortage,r.ingredient.unit)}</td>
    <td className="py-3">{r.firstAffectedOrder?<>{r.firstAffectedOrder.date}<div className="text-xs text-[#78695c]">{r.firstAffectedOrder.id}</div></>:'—'}</td>
    {onReceive&&<td className="py-3">{r.shortage>0&&!r.unitMismatch&&<button type="button" className="rounded-lg bg-[#8e5e42] px-2 py-1 text-white" onClick={()=>onReceive(r.ingredient.id,r.shortage,r.ingredient.unit)}>{language==='zh'?'收货':'Receive'}</button>}</td>}
   </tr>)}
   {active.length===0&&<tr><td colSpan={onReceive?6:5} className="py-5 text-center text-[#978a7f]">{language==='zh'?'当前范围内没有需采购的原材料。':'No ingredient purchases needed for this selection.'}</td></tr>}</tbody>
  </table></div>
  {!compact&&active.length>0&&<details className="mt-5 rounded-lg border border-[#e8ded4] bg-[#f8f4ef] p-4 text-sm"><summary className="cursor-pointer font-semibold">{language==='zh'?'查看各订单使用的原材料明细':'Show ingredient needs by order'}</summary>
   {active.filter(x=>x.orders.length>0).map(r=><div key={r.ingredient.id} className="mt-3 border-t pt-2"><b>{bilingualIngredient(r.ingredient.name)}</b>
    {r.orders.map(o=><div key={o.id} className="mt-1 flex justify-between gap-2"><span>{o.id} · {o.customer} · {o.date}</span><span className="font-semibold">{formatAlertQuantity(o.required,r.ingredient.unit)}</span></div>)}</div>)}
   <p className="mt-3 text-[#857365]">{language==='zh'?'显示的是该订单触发的额外制作批次用料；提前完成的一整批材料会计入最早需要该批次的订单。':'Quantities are attributed to the order that triggers another full batch; shared batches are counted once.'}</p></details>}
  <p className="mt-4 text-sm leading-relaxed text-[#74675c]">{language==='zh'?`所选范围：${orders.length} 笔订单 · ${missing.length} 种原材料缺货。此计划不会提前扣除库存；记录烘焙后才扣除原材料。`:`Selected: ${orders.length} orders · ${missing.length} ingredient shortages. Planned quantities do not deduct stock until baking is recorded.`}</p>
 </section>
}
