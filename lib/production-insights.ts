import {convert, getPiecesPerCan, type Recipe, type StockItem, type OrderItem} from './biscuit-data'

export type PlannedOrder = {
 id:string; customer:string; date:string; status:string; orderItems?:OrderItem[]
}
export type PlannedIngredient = {
 ingredient:StockItem; required:number; available:number; shortage:number;
 firstAffectedOrder?:{id:string;customer:string;date:string};
 orders:Array<{id:string;customer:string;date:string;required:number}>;
 unitMismatch?:string
}
export type PlannedRecipe = {
 recipe:Recipe; orderedCans:number; bakedAvailable:number; remainingCans:number;
 totalBaked:number; batchesNeeded:number
}
export type ProductionInsights = {
 orders:PlannedOrder[]; ingredients:PlannedIngredient[];
 recipes:PlannedRecipe[]; totalBaked:number; totalOrderedCans:number;
 totalRemainingCans:number; availableBakedCans:number;
}

/** Only delivery-relevant open orders, ordered by the earliest deadline. */
export function sortedOpenOrders(orders:PlannedOrder[]):PlannedOrder[]{
 const date=(value:string)=>{const t=Date.parse(value);return Number.isFinite(t)?t:Number.POSITIVE_INFINITY}
 return orders.filter(o=>o.status!=='Draft'&&o.status!=='Completed'&&o.status!=='Cancelled')
  .sort((a,b)=>date(a.date)-date(b.date)||a.id.localeCompare(b.id))
}
function sameDimension(a:string,b:string){
 const group=(u:string)=>u==='g'||u==='kg'?'mass':u==='ml'||u==='L'?'volume':'count'
 return group(a)===group(b)
}

/**
 * Distribute each new whole production batch to the first order that needs it.
 * Cumulative batch rounding prevents buying two batches for two orders that
 * can share one batch. Existing baked stock is applied to earlier orders first.
 *
 * This is a read-only forecast, NOT an inventory deduction or stock reservation.
 * The existing record_baked_cans RPC remains the sole actual ingredient deduction.
 */
export function buildProductionInsights(
 orders:PlannedOrder[], recipes:Recipe[], stock:StockItem[],
 bakedAvailable:Record<string,number>, bakedHistory:Record<string,number>
):ProductionInsights {
 const open=sortedOpenOrders(orders)
 const recipeById=new Map(recipes.map(r=>[r.id,r]))
 const ingredientById=new Map(stock.map(i=>[i.id,i]))
 const neededCans=new Map<string,number>()
 const cumulativeCans=new Map<string,number>()
 const batchesToDate=new Map<string,number>()
 const ingredientOrderLoads=new Map<string,PlannedIngredient['orders']>()
 const errors=new Map<string,string>()

 for(const order of open){
  const perOrder=new Map<string,number>()
  for(const item of order.orderItems??[]){
   const recipe=recipeById.get(item.recipeId)
   if(!recipe)continue
   const cans=item.cans!==undefined?Number(item.cans):Number(item.pieces??0)/getPiecesPerCan(recipe)
   if(!Number.isFinite(cans)||cans<=0)continue
   perOrder.set(recipe.id,(perOrder.get(recipe.id)??0)+cans)
  }
  for(const [recipeId,cans] of perOrder){
   const recipe=recipeById.get(recipeId)!
   const cumulative=(cumulativeCans.get(recipeId)??0)+cans
   cumulativeCans.set(recipeId,cumulative)
   neededCans.set(recipeId,cumulative)
   const outstanding=Math.max(0,Math.ceil(cumulative-1e-9)-(bakedAvailable[recipeId]??0))
   const batches=Math.ceil(Math.max(0,outstanding)/(recipe.cansPerBatch||1)-1e-9)
   const increment=Math.max(0,batches-(batchesToDate.get(recipeId)??0))
   batchesToDate.set(recipeId,batches)
   // Include every order relying on this ingredient, even if a previously
   // planned whole batch already covers it (zero extra purchase required).
   for(const part of recipe.ingredients){
    const ingredient=ingredientById.get(part.ingredientId)
    if(!ingredient)continue
    if(!sameDimension(part.unit,ingredient.unit)){
     errors.set(ingredient.id,`${recipe.name}: ${ingredient.name} is ${part.unit} in the recipe but ${ingredient.unit} in inventory`)
     continue
    }
    const amount=increment?convert(part.quantity*increment,part.unit,ingredient.unit):0
    const loads=ingredientOrderLoads.get(ingredient.id)??[]
    const existing=loads.find(l=>l.id===order.id)
    if(existing)existing.required+=amount
    else loads.push({id:order.id,customer:order.customer,date:order.date,required:amount})
    ingredientOrderLoads.set(ingredient.id,loads)
   }
  }
 }
 const ingredients=stock.map(ingredient=>{
  const loads=ingredientOrderLoads.get(ingredient.id)??[]
  const required=loads.reduce((sum,x)=>sum+x.required,0)
  let allocated=0
  let firstAffectedOrder:PlannedIngredient['firstAffectedOrder']
  for(const load of loads){
   allocated+=load.required
   if(!firstAffectedOrder&&allocated>ingredient.quantity+1e-8)
    firstAffectedOrder={id:load.id,customer:load.customer,date:load.date}
  }
  return {ingredient,required,available:ingredient.quantity,
   shortage:Math.max(0,required-ingredient.quantity),orders:loads,firstAffectedOrder,
   unitMismatch:errors.get(ingredient.id)}
 })
 const recipePlans=recipes.map(recipe=>{
  const orderedCans=neededCans.get(recipe.id)??0
  const bakedNow=Math.max(0,bakedAvailable[recipe.id]??0)
  return {recipe,orderedCans,bakedAvailable:bakedNow,
   remainingCans:Math.max(0,Math.ceil(orderedCans-1e-9)-bakedNow),
   totalBaked:Math.max(0,bakedHistory[recipe.id]??0),
   batchesNeeded:batchesToDate.get(recipe.id)??0}
 })
 return {
  orders:open,ingredients,recipes:recipePlans,
  totalBaked:recipePlans.reduce((s,p)=>s+p.totalBaked,0),
  totalOrderedCans:recipePlans.reduce((s,p)=>s+p.orderedCans,0),
  totalRemainingCans:recipePlans.reduce((s,p)=>s+p.remainingCans,0),
  availableBakedCans:recipePlans.reduce((s,p)=>s+p.bakedAvailable,0)
 }
}

/** Date-only planning. An order's due date is a local calendar day, not UTC. */
export type PurchaseWindowMode='next'|'week'|'all'
export function deliveryDay(value:string):number|null{
 const timestamp=Date.parse(value)
 if(!Number.isFinite(timestamp))return null
 const date=new Date(timestamp)
 return new Date(date.getFullYear(),date.getMonth(),date.getDate()).getTime()
}
/**
 * Default: all orders due today through the next seven days, plus unfinished
 * overdue orders. Never truncate a delivery day to an arbitrary order count.
 * Next selects ALL orders for the earliest outstanding delivery day.
 * Unknown due dates appear only in All orders to avoid misleading deadlines.
 */
export function purchaseWindowOrders(
 orders:PlannedOrder[],mode:PurchaseWindowMode,today:Date=new Date()
):PlannedOrder[]{
 if(mode==='all')return orders
 const due=orders.map(order=>({order,day:deliveryDay(order.date)}))
 if(mode==='next'){
  const earliest=due.find(item=>item.day!==null)?.day
  return earliest===undefined?[]:due.filter(item=>item.day===earliest).map(item=>item.order)
 }
 const midnight=new Date(today.getFullYear(),today.getMonth(),today.getDate()).getTime()
 const end=new Date(today.getFullYear(),today.getMonth(),today.getDate()+7).getTime()
 return due.filter(item=>item.day!==null&&item.day<=end).map(item=>item.order)
}

/** Calculate a shopping window, retaining chronological batch allocations.
 * The chosen 'next' or 'week' window is an earliest-due prefix of open orders,
 * so it includes all prior batch increments and does not truncate same-day
 * orders when computing shortages.
 */
export function ingredientWindow(
 insights:ProductionInsights, mode:PurchaseWindowMode,today:Date=new Date()
):{orders:PlannedOrder[];ingredients:PlannedIngredient[]}{
 const selected=purchaseWindowOrders(insights.orders,mode,today)
 const ids=new Set(selected.map(o=>o.id))
 return {orders:selected,ingredients:insights.ingredients.map(item=>{
  const loads=item.orders.filter(o=>ids.has(o.id))
  const required=loads.reduce((sum,o)=>sum+o.required,0)
  let running=0
  let firstAffectedOrder:PlannedIngredient['firstAffectedOrder']
  for(const o of loads){
   running+=o.required
   if(!firstAffectedOrder&&running>item.available+1e-8)
    firstAffectedOrder={id:o.id,customer:o.customer,date:o.date}
  }
  return {...item,orders:loads,required,shortage:Math.max(0,required-item.available),firstAffectedOrder}
 })}
}
