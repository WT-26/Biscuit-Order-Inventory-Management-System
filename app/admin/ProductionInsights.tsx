'use client'

import {useEffect,useMemo,useState} from 'react'
import {displayOrderLabel} from '@/lib/order-labels'
import {bilingualIngredient,formatAlertQuantity,getPiecesPerCan} from '@/lib/biscuit-data'
import {ingredientWindow,deliveryDay,overdueOrders,type PurchaseWindowMode,type ProductionInsights,type PlannedIngredient} from '@/lib/production-insights'

type Lang='en'|'zh'
// High-contrast colours, instead of similar shades of brown.
const palette=['#2563eb','#ea580c','#16a34a','#9333ea','#dc2626','#0891b2','#b45309','#be185d','#4f46e5','#0f766e','#7c2d12','#475569']
const number=(n:number)=>Number(n.toFixed(3)).toLocaleString()

export function ProductionDashboardPanel({data,language,onPlan,orderLabels}:{
 data:ProductionInsights;language:Lang;onPlan:()=>void;orderLabels:Record<string,string>
}){
 const [chartOpen,setChartOpen]=useState(false)
 const [selected,setSelected]=useState<string|null>(null)
 const chart=data.recipes.filter(p=>p.totalBaked>0).sort((a,b)=>b.totalBaked-a.totalBaked)
 const sum=chart.reduce((n,p)=>n+p.totalBaked,0)
 let pos=0
 const segments=chart.map((p,i)=>{
  const start=pos;pos+=p.totalBaked/sum*100
  return `${palette[i%palette.length]} ${start}% ${Math.max(start,pos-0.65)}%, #fffdf9 ${Math.max(start,pos-0.65)}% ${pos}%`
 })
 const focus=chart.find(p=>p.recipe.id===selected)
 const urgent=ingredientWindow(data,'week').ingredients.filter(i=>i.shortage>0).sort((a,b)=>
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
    <button type="button" onClick={onPlan} className="text-xs font-semibold text-[#8e5e42] underline">{language==='zh'?'准备未来7天内的订单':'Prepare orders due within 7 days'}</button></div>
   <div className="space-y-3">{data.recipes.filter(p=>p.orderedCans>0).map(p=><div key={p.recipe.id}>
    <div className="flex flex-wrap items-center justify-between gap-2 text-sm"><span className="font-semibold">{p.recipe.name}</span>
     <span>{language==='zh'?'可用':'Available'} {number(Math.min(p.bakedAvailable,p.orderedCans))} / {number(p.orderedCans)} · <b>{language==='zh'?'还需':'Still needed'} {number(p.remainingCans)}</b></span></div>
    <div className="mt-2 h-3 overflow-hidden rounded-full bg-[#efe4da]"><div className="h-full rounded-full bg-[#91a582]" style={{width:`${p.orderedCans?Math.min(100,p.bakedAvailable/p.orderedCans*100):0}%`}}/></div>
   </div>)}
   {data.recipes.every(p=>p.orderedCans<=0)&&<p className="text-xs text-[#978a7f]">{language==='zh'?'目前没有未完成订单。':'No outstanding orders.'}</p>}</div>
  </div>
  {urgent.length>0&&<div className="mt-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm leading-relaxed text-amber-950">
   <b>{language==='zh'?'原材料缺货提醒':'Ingredient shortage alert'}:</b> {bilingualIngredient(urgent[0].ingredient.name)} {language==='zh'?'仍缺':'short by'} {formatAlertQuantity(urgent[0].shortage,urgent[0].ingredient.unit)}
   {urgent[0].firstAffectedOrder&&<span> · {language==='zh'?'最早受影响交货日':'Earliest affected due date'}: {urgent[0].firstAffectedOrder.date} ({displayOrderLabel(urgent[0].firstAffectedOrder.id,orderLabels)})</span>}
  </div>}
 </section>
}

export function OrderPurchasePlanner({data,language,onReceive,orderLabels,onReviewOverdue}:{
 data:ProductionInsights;language:Lang;compact?:boolean;orderLabels:Record<string,string>;onReviewOverdue?:()=>void;
 onReceive?:(id:string,quantity:number,unit:PlannedIngredient['ingredient']['unit'])=>void
}){
 const [mode,setMode]=useState<PurchaseWindowMode>('week')
 const [today,setToday]=useState<Date|null>(null)
 // Refresh the local-calendar window after midnight if this page remains open.
 useEffect(()=>{setToday(new Date());const timer=window.setInterval(()=>setToday(new Date()),60_000);return()=>window.clearInterval(timer)},[])
 const {orders,ingredients}=useMemo(()=>ingredientWindow(data,mode,today??new Date()),[data,mode,today])
 const overdueCount=useMemo(()=>overdueOrders(data.orders,today??new Date()).length,[data,today])
 const groups=useMemo(()=>{
  const result:Array<{day:string;dateValue:number|null;orders:typeof orders}>=[]
  for(const order of orders){
   const day=deliveryDay(order.date)
   const group=result[result.length-1]
   if(group&&group.dateValue===day)group.orders.push(order)
   else result.push({day:order.date,dateValue:day,orders:[order]})
  }
  return result
 },[orders])
 const shortages=ingredients.filter(item=>item.shortage>0&&!item.unitMismatch)
 const mismatches=ingredients.filter(item=>item.unitMismatch)
 const recipes=new Map(data.recipes.map(plan=>[plan.recipe.id,plan.recipe]))
 const biscuitLines=(order:ProductionInsights['orders'][number],ingredientId?:string)=>{
  return (order.orderItems??[]).flatMap(item=>{
   const recipe=recipes.get(item.recipeId)
   if(!recipe || (ingredientId&&!recipe.ingredients.some(p=>p.ingredientId===ingredientId)))return []
   const cans=item.cans!==undefined?Number(item.cans):Number(item.pieces??0)/getPiecesPerCan(recipe)
   if(!Number.isFinite(cans)||cans<=0)return []
   return [{id:recipe.id,name:recipe.name,cans}]
  })
 }
 return <section className="mb-5 rounded-2xl border border-[#ebe3da] bg-white p-4 sm:p-6">
  <div className="flex flex-wrap items-start justify-between gap-4">
   <div>
    <h2 className="font-serif text-xl font-bold">{language==='zh'?'按订单采购原材料':'Ingredient shopping by order'}</h2>
    <p className="mt-2 max-w-2xl text-sm leading-relaxed text-[#74675c]">{language==='zh'?'只显示未来7日内待交货的订单，过期订单另行提醒；同一天的所有订单会合并计算原材料。':'All uncompleted orders due within the next 7 days are included. Overdue orders are reviewed separately; every order sharing a due date contributes to shopping needs.'}</p>
   </div>
   <div className="flex flex-wrap items-center gap-2">
    {onReviewOverdue&&<button type="button" onClick={onReviewOverdue} aria-label={language==='zh'?'检查过期订单':'Review overdue orders'} className="relative flex items-center gap-2 rounded-lg border border-[#dfcab9] bg-[#fffaf5] px-3 py-2 text-sm font-semibold text-[#8e5e42] hover:bg-[#f8eee6]">
      <span aria-hidden="true">⚠</span><span>{language==='zh'?'过期订单':'Overdue'}</span>{overdueCount>0&&<span aria-hidden="true" className="absolute -right-1 -top-1 size-2.5 rounded-full bg-red-600 ring-2 ring-white"/>}
      {overdueCount>0&&<span className="flex min-w-5 items-center justify-center rounded-full bg-red-600 px-1.5 py-0.5 text-xs font-bold text-white">{overdueCount}</span>}
     </button>}
    <div className="flex flex-wrap rounded-lg border border-[#e7dace] p-1">
    {([['week',language==='zh'?'未来7日内':'Next 7 days'],['all',language==='zh'?'全部订单':'All orders']] as const).map(([key,label])=><button key={key} type="button" onClick={()=>setMode(key)} aria-pressed={mode===key} className={`rounded-md px-3 py-2 text-sm font-semibold ${mode===key?'bg-[#8e5e42] text-white':'text-[#866f5e] hover:bg-[#f5eee7]'}`}>{label}</button>)}
    </div>
   </div>
  </div>
  <h3 className="mt-6 text-base font-bold">{language==='zh'?'需要交货的订单':'Orders requiring preparation'} <span className="ml-1 text-sm font-normal text-[#827365]">({orders.length} {language==='zh'?'笔，':'orders, '}{groups.length} {language==='zh'?'个交货日':'delivery days'})</span></h3>
  <div className="mt-3 space-y-5">
   {groups.map(group=><section key={group.day} className="space-y-3">
    <div className="flex flex-wrap items-center gap-2 border-b border-[#eadfd4] pb-2">
     <b className="text-sm text-[#6f503c]">{group.day}</b>
     <span className="rounded-full bg-[#f4e8dc] px-2.5 py-1 text-xs font-semibold text-[#794d34]">{group.orders.length} {language==='zh'?'笔订单':'orders'}</span>
     {today&&group.dateValue!==null&&group.dateValue<new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime()&&<span className="text-xs font-semibold text-red-700">{language==='zh'?'已逾期':'Overdue'}</span>}
    </div>
    <div className="grid gap-3 lg:grid-cols-3">
   {group.orders.map(order=><div key={order.id} className="rounded-xl border border-[#e8dcd0] bg-[#fffdf9] p-4">
    <div className="flex items-start justify-between gap-3">
     <div className="min-w-0"><span className="text-xs font-semibold text-[#9b6b4e]">{displayOrderLabel(order.id,orderLabels)}</span><p className="mt-1 break-words text-base font-bold text-[#332a23]">{order.customer}</p></div>
     <div className="shrink-0 text-right"><span className="block text-xs text-[#837265]">{language==='zh'?'交货日期':'Due date'}</span><b className="text-sm">{order.date}</b></div>
    </div>
    <div className="mt-3 border-t border-[#ebe0d5] pt-3">
     <span className="text-xs font-semibold text-[#817264]">{language==='zh'?'订购的饼干':'Biscuits ordered'}</span>
     {biscuitLines(order).length>0?<div className="mt-2 space-y-1.5">
      {biscuitLines(order).map((item,index)=><div key={item.id+'-'+index} className="flex justify-between gap-3 text-sm"><span className="min-w-0 break-words">{item.name}</span><b className="shrink-0">{number(item.cans)} {language==='zh'?'罐':'cans'}</b></div>)}
     </div>:<p className="mt-1 text-sm text-[#81766d]">{language==='zh'?'暂无饼干明细':'No biscuit details'}</p>}
    </div>
   </div>)}
    </div>
   </section>)}
   {orders.length===0&&<p className="text-sm text-[#81766d]">{language==='zh'?(mode==='week'?'未来7天内没有待交货订单。':'没有符合条件的订单。'):(mode==='week'?'No outstanding orders due within the next 7 days.':'No orders in the selected window.')}</p>}
  </div>
  <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
   <div><h3 className="text-lg font-bold">{language==='zh'?'需要补货的原材料':'Ingredients to buy'}</h3>
    <p className="mt-1 text-sm text-[#817265]">{language==='zh'?'库存足够的原材料不会显示在这里。':'Ingredients already covered by stock are hidden.'}</p></div>
   <span className={`rounded-full px-3 py-1.5 text-sm font-bold ${shortages.length?'bg-amber-100 text-amber-900':'bg-emerald-50 text-emerald-800'}`}>{shortages.length} {language==='zh'?'种缺货':'shortages'}</span>
  </div>
  {mismatches.length>0&&<div role="alert" className="mt-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900">
   <b>{language==='zh'?'部分原材料无法计算：':'Some ingredients could not be calculated:'}</b>
   <ul className="mt-2 list-inside list-disc">{mismatches.map(item=><li key={item.ingredient.id}>{item.unitMismatch}</li>)}</ul>
   <p className="mt-2">{language==='zh'?'请先在饼干配方中修正单位。':'Correct these recipe units before relying on the shopping amounts.'}</p>
  </div>}
  <div className="mt-4 space-y-4">
   {shortages.map(item=>{
    const relatedOrders=orders.filter(order=>item.orders.some(load=>load.id===order.id))
    return <article key={item.ingredient.id} className="rounded-2xl border border-amber-200 bg-[#fffdf9] p-4 sm:p-5">
     <div className="flex flex-wrap items-start justify-between gap-3">
      <div><h4 className="text-lg font-bold text-[#302720]">{bilingualIngredient(item.ingredient.name)}</h4>
       <p className="mt-1 text-sm text-[#796b5d]">{language==='zh'?'总需求':'Required'}: <b>{formatAlertQuantity(item.required,item.ingredient.unit)}</b> · {language==='zh'?'现有库存':'In stock'}: <b>{formatAlertQuantity(item.available,item.ingredient.unit)}</b></p></div>
      <div className="rounded-xl bg-amber-100 px-4 py-3 text-right"><span className="block text-xs font-semibold text-amber-900">{language==='zh'?'还需要购买':'Still need to buy'}</span>
       <b className="block text-xl text-[#a33a22]">{formatAlertQuantity(item.shortage,item.ingredient.unit)}</b></div>
     </div>
     <p className="mt-3 text-sm text-[#685b4d]">
      <b>{language==='zh'?'最早受影响交货日':'Earliest affected delivery'}:</b> {item.firstAffectedOrder?.date??'—'}
      <span className="ml-2 text-[#8f7a68]">· {relatedOrders.length} {language==='zh'?'笔订单使用':'orders use this ingredient'}</span>
     </p>
     <div className="mt-4 border-t border-[#eee3d8] pt-3">
      <h5 className="text-sm font-semibold">{language==='zh'?'哪些订单与饼干需要这项原材料？':'Which orders and biscuits use this ingredient?'}</h5>
      <div className="mt-2 grid gap-2 md:grid-cols-3">
       {relatedOrders.map(order=><div key={order.id} className="rounded-xl border border-[#eee3d9] bg-white p-3">
        <div className="flex flex-wrap items-start justify-between gap-2"><b className="text-sm">{order.customer}</b><span className="text-xs text-[#806e5f]">{order.date}</span></div>
        <div className="mt-2 space-y-1">{biscuitLines(order,item.ingredient.id).map((biscuit,index)=><div key={biscuit.id+'-'+index} className="flex justify-between gap-2 text-sm"><span>{biscuit.name}</span><span className="shrink-0 font-semibold">{number(biscuit.cans)} {language==='zh'?'罐':'cans'}</span></div>)}</div>
       </div>)}
      </div>
     </div>
     {onReceive&&<button type="button" className="mt-4 rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white" onClick={()=>onReceive(item.ingredient.id,item.shortage,item.ingredient.unit)}>{language==='zh'?'确认收货入库':'Receive purchased stock'}</button>}
    </article>
   })}
   {shortages.length===0&&<div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-sm font-medium text-emerald-900">{orders.length===0?(language==='zh'?'没有待处理订单。':'No outstanding orders.'):(language==='zh'?'所选订单的原材料库存足够，目前不需要购买。':'Enough ingredients for the selected orders. No shopping needed right now.')}</div>}
  </div>
  <p className="mt-5 text-sm leading-relaxed text-[#74675c]">{language==='zh'?'需求按完整制作批次计算，已制作的饼干优先供应最早的订单。计划不会预先扣除库存，只有记录烘焙时才会实际扣除。':'Requirements use whole recipe batches, with baked cans serving earlier orders first. Planning does not deduct stock; ingredients are deducted when baking is recorded.'}</p>
 </section>
}
