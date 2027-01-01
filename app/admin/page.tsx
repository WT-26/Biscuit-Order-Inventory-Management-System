'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from '@supabase/supabase-js'
import { getSupabase } from '@/lib/supabase'
import { LanguageProvider, useLanguage } from '@/components/language-provider'
import {buildProductionInsights,ingredientWindow,overdueOrders,type ProductionInsights} from '@/lib/production-insights'
import {ProductionDashboardPanel,OrderPurchasePlanner} from './ProductionInsights'
import {buildOrderLabels,displayOrderLabel} from '@/lib/order-labels'
import { calculateRequirements, convert, planProduction, getPiecesPerCan, formatQuantity, formatAlertQuantity, bilingualIngredient, suggestedIngredients, sampleRecipes, sampleStock, type Recipe, type StockItem, type Unit, type OrderItem } from '@/lib/biscuit-data'
import {
  AlertTriangle, Bell, CalendarDays, Check, ChevronDown, ClipboardList, Clock3,
  Cookie, Factory, FileText, Home, Inbox, Layers3, Menu, Package, Plus, Search,
  Settings, ShoppingCart, SlidersHorizontal, Sparkles, TrendingUp, X,
} from 'lucide-react'

type Status = 'Draft' | 'Pending' | 'In Progress' | 'Completed' | 'Cancelled'
type Order = { id: string; createdAt?:string; orderNumber?:number|null; confirmedAt?:string|null; customer: string; items: string; qty: string; date: string; status: Status; method: string; shortage?: boolean; orderItems?: OrderItem[]; totalPrice?:number|null }

type BakingAllocation = {orderId:string;recipeId:string;cans:number}
type BakingEvent = {id:string;recipeId:string;cans:number;batchCount:number|null;bakedAt:string;note:string;discardedCans:number;ingredientSnapshotAvailable:boolean;discardLog:{cans:number;reason:string;at:string}[]}
type BakingAction = 'edit'|'discard'|'delete'
type LegacyRestorePreview = {eventId:string;cans:number;discardedCans:number;batches:number;ingredients:{ingredientId:string;name:string;unit:string;quantity:string;recipeUnit:string;perBatch:string}[]}
type BakingAdjustment = {action:BakingAction;cans?:number;batches?:number|null;reason?:string;legacyPreview?:LegacyRestorePreview}
type GuestContact = { order_id:string; phone:string; email:string|null; placed_at?:string|null }
type ShoppingItem = { id:string; ingredientId:string; quantity:number; unit:Unit }
const ingredientNameCollator = new Intl.Collator('en', { sensitivity: 'base' })
const compareIngredientNames = (a:string,b:string) => ingredientNameCollator.compare(a.trim(),b.trim())
type Ingredient = { name: string; stock: string; min: string; unit: string; status: 'Good' | 'Low' | 'Out' }

const initialOrders: Order[] = [
  { id: 'ORD-1048', customer: 'Alicia Wong', items: 'Peanut Biscuit, Butter Cookies', qty: '250 pcs', date: 'Oct 28, 2026', status: 'In Progress', method: 'Delivery', orderItems: [{ recipeId: 'peanut-recipe', pieces: 150 }, { recipeId: 'butter-recipe', pieces: 100 }] },
  { id: 'ORD-1047', customer: 'Benjamin Lee', items: 'Almond Biscuit', qty: '4 boxes', date: 'Oct 29, 2026', status: 'Pending', method: 'Pickup', shortage: true, orderItems: [{ recipeId: 'almond-recipe', pieces: 240 }] },
  { id: 'ORD-1046', customer: 'Cindy Tan', items: 'Chocolate Chip', qty: '180 pcs', date: 'Oct 30, 2026', status: 'Pending', method: 'Delivery', orderItems: [{ recipeId: 'chocolate-recipe', pieces: 180 }] },
  { id: 'ORD-1045', customer: 'Daniel Lim', items: 'Peanut Biscuit', qty: '100 pcs', date: 'Nov 02, 2026', status: 'Pending', method: 'Pickup', orderItems: [{ recipeId: 'peanut-recipe', pieces: 100 }] },
  { id: 'ORD-1044', customer: 'Emilia Goh', items: 'Butter Cookies', qty: '3 boxes', date: 'Nov 04, 2026', status: 'Completed', method: 'Delivery' },
]
const ingredients: Ingredient[] = [
  { name: 'Peanut', stock: '800 g', min: '500 g', unit: 'g', status: 'Good' },
  { name: 'Flour', stock: '5.0 kg', min: '1.0 kg', unit: 'kg', status: 'Good' },
  { name: 'Butter', stock: '420 g', min: '500 g', unit: 'g', status: 'Low' },
  { name: 'Almond', stock: '0 g', min: '300 g', unit: 'g', status: 'Out' },
]
const nav = [
  { label: 'Dashboard', icon: Home }, { label: 'Customer Orders', icon: ClipboardList }, { label: 'Biscuit Recipes', icon: Cookie },
  { label: 'Ingredient Inventory', icon: Package }, { label: 'Ingredient Calculator', icon: SlidersHorizontal }, { label: 'Shopping List', icon: ShoppingCart },
  { label: 'Production Planning', icon: Factory }, { label: 'Order Calendar', icon: CalendarDays }, { label: 'Notifications', icon: Bell }, { label: 'Settings', icon: Settings },
]

function StatusPill({ status }: { status: string }) { const {tr}=useLanguage()
  const styles: Record<string, string> = { Draft: 'bg-[#eceaf7] text-[#655298]', Pending: 'bg-[#fff4df] text-[#a36514]', 'In Progress': 'bg-[#e9f0ff] text-[#4568a9]', Completed: 'bg-[#e5f5ed] text-[#287a51]', Cancelled: 'bg-[#f7e8e6] text-[#a34d44]', Good: 'bg-[#e5f5ed] text-[#287a51]', Low: 'bg-[#fff4df] text-[#a36514]', Out: 'bg-[#f7e8e6] text-[#a34d44]' }
  return <span className={`inline-flex items-center rounded-full px-2.5 py-1 text-[11px] font-semibold ${styles[status] || 'bg-[#f2eee9] text-[#746c65]'}`}>{tr(status)}</span>
}

function useUtcDate(language:'en'|'zh') {
  const [date,setDate]=useState('')
  useEffect(()=>{
    const refresh=()=>setDate(new Intl.DateTimeFormat(language==='zh'?'zh-CN':'en-US',{
      timeZone:'UTC',weekday:'long',year:'numeric',month:'long',day:'numeric'
    }).format(new Date()))
    refresh()
    const interval=window.setInterval(refresh,60_000)
    return ()=>window.clearInterval(interval)
  },[language])
  return date
}

export default function Page() { return <LanguageProvider><BiscuitFlowPage /></LanguageProvider> }
function BiscuitFlowPage() {
  const { language, setLanguage, tr } = useLanguage()
  const utcDate=useUtcDate(language)
  const [active, setActive] = useState('Dashboard')
  const [orders, setOrders] = useState<Order[]>([])
  const [recipes, setRecipes] = useState<Recipe[]>([])
  const [stock, setStock] = useState<StockItem[]>([])
  const [guestContacts,setGuestContacts]=useState<Record<string,GuestContact>>({})
  const [shoppingItems,setShoppingItems]=useState<ShoppingItem[]>([])
  const [bakingEvents,setBakingEvents]=useState<BakingEvent[]>([])
  const [bakingAllocations,setBakingAllocations]=useState<BakingAllocation[]>([])
  const [bakeSaving,setBakeSaving]=useState(false)
  const [bakeDeletingId,setBakeDeletingId]=useState<string|null>(null)
  const [hydrated, setHydrated] = useState(false)
  const [user,setUser] = useState<User|null>(null)
  const [authChecked,setAuthChecked] = useState(false)
  const [isAdmin,setIsAdmin] = useState(false)
  const [roleChecked,setRoleChecked] = useState(false)
  const [cloudError,setCloudError] = useState('')
  const [busy,setBusy] = useState(false)
  const previous = useRef({orders:new Map<string,string>(),recipes:new Map<string,string>(),stock:new Map<string,string>(),shopping:new Map<string,string>()})
  const [search, setSearch] = useState('')
  const [showAdd, setShowAdd] = useState(false)
  const [overdueOpen,setOverdueOpen]=useState(false)
  const [overdueSelected,setOverdueSelected]=useState<string[]>([])
  const [overdueBusy,setOverdueBusy]=useState(false)
  const [overdueError,setOverdueError]=useState('')
  const [numberingReady,setNumberingReady]=useState(false)
  const [confirmingOrder,setConfirmingOrder]=useState<string|null>(null)
  const [menuOpen, setMenuOpen] = useState(false)
  // Lock the page behind both order modals, while retaining scroll inside them.
  useEffect(()=>{
    if(!showAdd&&!overdueOpen)return
    const bodyOverflow=document.body.style.overflow
    const htmlOverflow=document.documentElement.style.overflow
    document.body.style.overflow='hidden'
    document.documentElement.style.overflow='hidden'
    return ()=>{
      document.body.style.overflow=bodyOverflow
      document.documentElement.style.overflow=htmlOverflow
    }
  },[showAdd,overdueOpen])

  const client = getSupabase()
  useEffect(() => {
    if (!client) { setAuthChecked(true);return }
    let live = true
    client.auth.getUser().then(({data,error})=>{if(!live)return;if(error)setCloudError(error.message);setUser(data.user);setAuthChecked(true)})
    const {data:{subscription}}=client.auth.onAuthStateChange((_event,session)=>{if(live)setUser(session?.user??null)})
    return ()=>{live=false;subscription.unsubscribe()}
  },[client])
  useEffect(()=>{
    if(!client||!user){setIsAdmin(false);setRoleChecked(false);return}
    let live=true
    setRoleChecked(false)
    client.rpc('is_bakery_admin').then(({data,error})=>{
      if(!live)return
      setIsAdmin(!error&&data===true)
      setRoleChecked(true)
      if(error)setCloudError('Admin permission check failed: '+error.message)
    })
    return ()=>{live=false}
  },[client,user?.id])
  useEffect(()=>{
    if(!client||!user||!isAdmin){setHydrated(false);return}
    let live=true
    setHydrated(false)
    setCloudError('')
    client.from('biscuit_orders').select('order_number').limit(1).then(({error})=>{
      if(live){setNumberingReady(!error);if(error)setCloudError('Order numbering migration required: run supabase/migrations/20261129_draft_confirm_order_numbers.sql in Supabase. '+error.message)}
    })
    Promise.all([
      client.from('biscuit_orders').select('*'),
      client.from('biscuit_recipes').select('*'),
      client.from('biscuit_stock').select('*'),
      client.from('biscuit_shopping_items').select('*'),
      client.from('biscuit_guest_order_contacts').select('order_id,phone,email,placed_at'),
      client.from('biscuit_baking_events').select('*').order('baked_at',{ascending:false}),
      client.from('biscuit_baking_allocations').select('order_id,recipe_id,cans'),
    ]).then(([o,r,i,shopping,contacts,baking,allocations])=>{
      const error=o.error||r.error||i.error||contacts.error||baking.error||allocations.error
      if(shopping.error)setCloudError('Shopping list setup needed: run 20261026_cans_shopping.sql in Supabase SQL Editor. '+shopping.error.message)
      if(!live)return
      if(error){setCloudError(error.message);return}
      const loadedOrders:Order[]=(o.data??[]).map(x=>({id:x.id,createdAt:x.created_at??undefined,orderNumber:x.order_number==null?null:Number(x.order_number),confirmedAt:x.confirmed_at??null,customer:x.customer,items:x.items,qty:x.qty,date:x.date,status:x.status as Status,method:x.method,shortage:x.shortage,orderItems:x.order_items??[],totalPrice:x.total_price==null?null:Number(x.total_price)}))
      const loadedRecipes:Recipe[]=(r.data??[]).map(x=>({id:x.id,name:x.name,yieldPieces:Number(x.yield_pieces),published:x.is_published===true,pricePerCan:Number(x.price_per_can??0),imageUrl:x.image_url??'',cansPerBatch:Number(x.cans_per_batch??1),ingredients:x.ingredients??[]}))
      const loadedStock:StockItem[]=(i.data??[]).map(x=>({id:x.id,name:x.name,quantity:Number(x.quantity),minimum:Number(x.minimum),unit:x.unit as Unit}))
      const loadedShopping:ShoppingItem[]=(shopping.data??[]).map(x=>({id:x.id,ingredientId:x.ingredient_id,quantity:Number(x.requested_quantity),unit:x.unit as Unit}))
      previous.current={
        orders:new Map(loadedOrders.map(x=>[x.id,JSON.stringify(x)])),
        recipes:new Map(loadedRecipes.map(x=>[x.id,JSON.stringify(x)])),
        stock:new Map(loadedStock.map(x=>[x.id,JSON.stringify(x)])),
        shopping:new Map(loadedShopping.map(x=>[x.id,JSON.stringify(x)]))
      }
      setBakingAllocations((allocations.data??[]).map(x=>({orderId:x.order_id,recipeId:x.recipe_id,cans:Number(x.cans)})));setBakingEvents((baking.data??[]).map(x=>({id:x.id,recipeId:x.recipe_id,cans:Number(x.cans),batchCount:x.batch_count==null?null:Number(x.batch_count),bakedAt:x.baked_at,note:x.note??'',discardedCans:Number(x.discarded_cans??0),ingredientSnapshotAvailable:Array.isArray(x.ingredient_snapshot)&&x.ingredient_snapshot.length>0&&x.batch_count!=null,discardLog:Array.isArray(x.discard_log)?x.discard_log:[]})));setGuestContacts(Object.fromEntries((contacts.data??[]).map(c=>[c.order_id,c as GuestContact])));setOrders(loadedOrders);setRecipes(loadedRecipes);setStock(loadedStock);setShoppingItems(loadedShopping);setHydrated(true)
    }).catch(e=>{if(live)setCloudError(String(e))})
    return ()=>{live=false}
  },[client,user?.id,isAdmin])
  useEffect(()=>{
    if(!hydrated||!client||!user)return
    const changed=orders.filter(x=>previous.current.orders.get(x.id)!==JSON.stringify(x))
    if(!changed.length)return
    // UPDATE existing rows, not UPSERT: an INSERT...ON CONFLICT would fire the
    // order-number INSERT trigger even when merely editing an existing order.
    Promise.all(changed.map(async x=>{
      const row={customer:x.customer,items:x.items,qty:x.qty,date:x.date,status:x.status,method:x.method,shortage:x.shortage??false,order_items:x.orderItems??[]}
      const {data,error}=await client.from('biscuit_orders').update(row).eq('owner_id',user.id).eq('id',x.id).select('id,order_number,confirmed_at').single()
      if(error)throw error
      return {order:x,number:data.order_number,confirmedAt:data.confirmed_at}
    })).then(saved=>{
      saved.forEach(({order,number,confirmedAt})=>{
        // Preserve permanent DB-issued fields even on status edits.
        previous.current.orders.set(order.id,JSON.stringify({...order,orderNumber:number==null?null:Number(number),confirmedAt}))
      })
      client.from('biscuit_baking_allocations').select('order_id,recipe_id,cans').then(({data,error:allocationError})=>{
        if(allocationError)setCloudError('Allocation refresh failed: '+allocationError.message)
        else setBakingAllocations((data??[]).map(x=>({orderId:x.order_id,recipeId:x.recipe_id,cans:Number(x.cans)})))
      })
    }).catch(error=>{
      setCloudError('Order save failed: '+(error instanceof Error?error.message:String(error)))
      // Roll optimistic status updates back to the last confirmed server state.
      setOrders(current=>current.map(o=>{
        const saved=previous.current.orders.get(o.id)
        if(!saved||!changed.some(x=>x.id===o.id))return o
        try{return JSON.parse(saved) as Order}catch{return o}
      }))
    })
  },[orders,hydrated,client,user])
  useEffect(()=>{
    if(!hydrated||!client||!user)return
    const changed=recipes.filter(x=>previous.current.recipes.get(x.id)!==JSON.stringify(x))
    if(!changed.length)return
    const rows=changed.map(x=>({owner_id:user.id,id:x.id,name:x.name,yield_pieces:x.yieldPieces,is_published:x.published??false,price_per_can:x.pricePerCan??0,cans_per_batch:x.cansPerBatch??1,ingredients:x.ingredients,image_url:x.imageUrl??null}))
    client.from('biscuit_recipes').upsert(rows,{onConflict:'owner_id,id'}).then(({error})=>{
      if(error)setCloudError('Recipe save failed: '+error.message)
      else changed.forEach(x=>previous.current.recipes.set(x.id,JSON.stringify(x)))
    })
  },[recipes,hydrated,client,user])
  useEffect(()=>{
    if(!hydrated||!client||!user)return
    const changed=stock.filter(x=>previous.current.stock.get(x.id)!==JSON.stringify(x))
    if(!changed.length)return
    const rows=changed.map(x=>({owner_id:user.id,id:x.id,name:x.name,quantity:x.quantity,minimum:x.minimum,unit:x.unit}))
    client.from('biscuit_stock').upsert(rows,{onConflict:'owner_id,id'}).then(({error})=>{
      if(error)setCloudError('Stock save failed: '+error.message)
      else changed.forEach(x=>previous.current.stock.set(x.id,JSON.stringify(x)))
    })
  },[stock,hydrated,client,user])
  useEffect(()=>{
    if(!hydrated||!client||!user)return
    const changed=shoppingItems.filter(x=>previous.current.shopping.get(x.id)!==JSON.stringify(x))
    const removed=[...previous.current.shopping.keys()].filter(id=>!shoppingItems.some(x=>x.id===id))
    if(changed.length){
      client.from('biscuit_shopping_items').upsert(changed.map(x=>({owner_id:user.id,id:x.id,ingredient_id:x.ingredientId,requested_quantity:x.quantity,unit:x.unit})),{onConflict:'owner_id,id'}).then(({error})=>{
        if(error)setCloudError('Shopping list save failed: '+error.message)
        else changed.forEach(x=>previous.current.shopping.set(x.id,JSON.stringify(x)))
      })
    }
    if(removed.length){
      client.from('biscuit_shopping_items').delete().in('id',removed).eq('owner_id',user.id).then(({error})=>{
        if(error)setCloudError('Shopping item removal failed: '+error.message)
        else removed.forEach(id=>previous.current.shopping.delete(id))
      })
    }
  },[shoppingItems,hydrated,client,user])
  useEffect(()=>{
    if(user&&roleChecked&&!isAdmin)window.location.replace('/')
  },[user?.id,roleChecked,isAdmin])
  async function signIn(e:React.FormEvent<HTMLFormElement>){
    e.preventDefault();if(!client)return
    setBusy(true);setCloudError('')
    const data=new FormData(e.currentTarget)
    const {error}=await client.auth.signInWithPassword({email:String(data.get('email')),password:String(data.get('password'))})
    if(error)setCloudError(error.message)
    setBusy(false)
  }
  async function recordBaking(recipeId:string,cans:number,batchCount:number,note:string){
    if(!client||!user||!isAdmin||bakeSaving||bakeDeletingId)throw new Error('Admin session required')
    setBakeSaving(true)
    try{
      const {error}=await client.rpc('record_baked_batches',{p_recipe_id:recipeId,p_cans:cans,p_batches:batchCount,p_note:note})
      if(error)throw new Error(error.code==='PGRST202'?(language==='zh'?'请先在 Supabase 执行 20270101_record_baking_batches.sql。':'Run 20270101_record_baking_batches.sql in Supabase SQL Editor before recording batches.'):error.message)
      const response=await client.from('biscuit_baking_events').select('*').order('baked_at',{ascending:false})
      if(response.error)throw new Error('Baking saved but history refresh failed: '+response.error.message)
      setBakingEvents((response.data??[]).map(x=>({id:x.id,recipeId:x.recipe_id,cans:Number(x.cans),batchCount:x.batch_count==null?null:Number(x.batch_count),bakedAt:x.baked_at,note:x.note??'',discardedCans:Number(x.discarded_cans??0),ingredientSnapshotAvailable:Array.isArray(x.ingredient_snapshot)&&x.ingredient_snapshot.length>0&&x.batch_count!=null,discardLog:Array.isArray(x.discard_log)?x.discard_log:[]})))
      const stockResult=await client.from('biscuit_stock').select('*')
      if(stockResult.error)throw new Error('Baking saved, but ingredient inventory refresh failed: '+stockResult.error.message)
      const refreshed:StockItem[]=(stockResult.data??[]).map(x=>({id:x.id,name:x.name,quantity:Number(x.quantity),minimum:Number(x.minimum),unit:x.unit as Unit}))
      previous.current.stock=new Map(refreshed.map(x=>[x.id,JSON.stringify(x)]))
      setStock(refreshed)
    }finally{setBakeSaving(false)}
  }
  async function previewLegacyRestore(event:BakingEvent):Promise<LegacyRestorePreview>{
    if(!client||!user||!isAdmin)throw new Error('Admin session required')
    const {data,error}=await client.rpc('restore_legacy_baking_record',{p_event_id:event.id})
    if(error)throw new Error(error.code==='PGRST202'?(language==='zh'?'请先在 Supabase 执行 20270101_restore_legacy_baking_records.sql。':'Run 20270101_restore_legacy_baking_records.sql in Supabase SQL Editor first.'):error.message)
    if(!data||data.eventId!==event.id||!Array.isArray(data.ingredients)||data.ingredients.length===0)throw new Error('Invalid restoration preview')
    return data as LegacyRestorePreview
  }
  async function adjustBakingRecord(event:BakingEvent,change:BakingAdjustment){
    if(!client||!user||!isAdmin||bakeDeletingId||bakeSaving)throw new Error('Admin session required or another baking operation is in progress')
    setBakeDeletingId(event.id)
    try{
      if(change.action==='delete'&&!event.ingredientSnapshotAvailable&&!change.legacyPreview)throw new Error('Review and confirm the legacy restoration preview first')
      const {error}=change.action==='delete'&&change.legacyPreview
        ?await client.rpc('restore_legacy_baking_record',{p_event_id:event.id,p_confirmed_preview:change.legacyPreview})
        :await client.rpc('adjust_baking_record',{p_event_id:event.id,p_action:change.action,p_cans:change.cans??null,p_batches:change.batches??null,p_reason:change.reason??''})
      if(error)throw new Error(error.code==='PGRST202'?(language==='zh'?'请先在 Supabase 执行相关烘焙记录 SQL 更新。':'Run the baking record SQL migrations in Supabase SQL Editor first.'):error.message)
      const [response,stockResult]=await Promise.all([client.from('biscuit_baking_events').select('*').order('baked_at',{ascending:false}),client.from('biscuit_stock').select('*')])
      if(!response.error)setBakingEvents((response.data??[]).map(x=>({id:x.id,recipeId:x.recipe_id,cans:Number(x.cans),batchCount:x.batch_count==null?null:Number(x.batch_count),bakedAt:x.baked_at,note:x.note??'',discardedCans:Number(x.discarded_cans??0),ingredientSnapshotAvailable:Array.isArray(x.ingredient_snapshot)&&x.ingredient_snapshot.length>0&&x.batch_count!=null,discardLog:Array.isArray(x.discard_log)?x.discard_log:[]})))
      if(!stockResult.error){
        const refreshed:StockItem[]=(stockResult.data??[]).map(x=>({id:x.id,name:x.name,quantity:Number(x.quantity),minimum:Number(x.minimum),unit:x.unit as Unit}))
        previous.current.stock=new Map(refreshed.map(x=>[x.id,JSON.stringify(x)]))
        setStock(refreshed)
      }
      if(response.error||stockResult.error){
        setCloudError(language==='zh'?'操作已保存，但刷新失败。请重新加载页面。':'Adjustment saved, but refresh failed. Reload the page before making another change.')
      }
    }finally{setBakeDeletingId(null)}
  }
  async function uploadRecipePhoto(recipe:Recipe,file:File):Promise<string>{
    if(!client||!user||!isAdmin)throw new Error('Admin session required')
    if(!['image/webp','image/jpeg','image/png'].includes(file.type))throw new Error('Choose a WebP, JPEG or PNG photo.')
    if(file.size>2*1024*1024)throw new Error('Photo must be smaller than 2 MB.')
    const extension=file.type==='image/png'?'png':file.type==='image/jpeg'?'jpg':'webp'
    const path=user.id+'/'+recipe.id+'/'+crypto.randomUUID()+'.'+extension
    const {error}=await client.storage.from('biscuit-photos').upload(path,file,{cacheControl:'3600',upsert:false,contentType:file.type})
    if(error)throw new Error(error.message+' (Apply the public photos migration in Supabase first.)')
    const {data}=client.storage.from('biscuit-photos').getPublicUrl(path)
    if(!data.publicUrl)throw new Error('Photo upload succeeded but public URL is unavailable')
    return data.publicUrl
  }
  async function receiveIngredient(id:string,quantity:number,unit:Unit,shoppingId?:string){
    if(!client||!user||!isAdmin)throw new Error('Admin session required')
    const {error}=await client.rpc('receive_biscuit_ingredient',{p_ingredient_id:id,p_quantity:quantity,p_unit:unit})
    if(error)throw new Error(error.message)
    const refreshed=await client.from('biscuit_stock').select('*')
    if(refreshed.error)throw new Error('Stock received but refresh failed: '+refreshed.error.message)
    const newStock:StockItem[]=(refreshed.data??[]).map(x=>({id:x.id,name:x.name,quantity:Number(x.quantity),minimum:Number(x.minimum),unit:x.unit as Unit}))
    previous.current.stock=new Map(newStock.map(x=>[x.id,JSON.stringify(x)]))
    setStock(newStock)
    if(shoppingId)setShoppingItems(old=>old.filter(x=>x.id!==shoppingId))
  }
  async function deleteIngredient(ingredientId:string){
    if(!client||!user||!isAdmin)throw new Error('Admin session required')
    const {error}=await client.rpc('delete_biscuit_ingredient',{p_ingredient_id:ingredientId})
    if(error)throw new Error(error.message)
    previous.current.stock.delete(ingredientId)
    setStock(old=>old.filter(item=>item.id!==ingredientId))
  }
  const sortedStock = useMemo(() => [...stock].sort((a,b) => compareIngredientNames(a.name,b.name) || a.id.localeCompare(b.id)), [stock])
  const bakedTotals=useMemo(()=>Object.fromEntries(recipes.map(r=>[r.id,Math.max(0,bakingEvents.filter(e=>e.recipeId===r.id).reduce((a,e)=>a+e.cans-e.discardedCans,0)-bakingAllocations.filter(a=>a.recipeId===r.id).reduce((n,a)=>n+a.cans,0))])),[recipes,bakingEvents,bakingAllocations])
  const totalBakedHistory=useMemo(()=>Object.fromEntries(recipes.map(r=>[r.id,bakingEvents.filter(e=>e.recipeId===r.id).reduce((n,e)=>n+e.cans,0)])),[recipes,bakingEvents])
  const insights=useMemo(()=>buildProductionInsights(orders,recipes,sortedStock,bakedTotals,totalBakedHistory),[orders,recipes,sortedStock,bakedTotals,totalBakedHistory])
  const orderLabels=useMemo(()=>buildOrderLabels(orders),[orders])
  const overdueList=overdueOrders(orders)
  const productionRemaining=useMemo(()=>planProduction(orders.map(o=>({id:o.id,status:o.status,items:o.orderItems??[]})),recipes).map(p=>({...p,baked:bakedTotals[p.recipe.id]??0,remaining:Math.max(0,Math.ceil(p.cans)-(bakedTotals[p.recipe.id]??0))})),[orders,recipes,bakedTotals])
  const requirements = useMemo(() => calculateRequirements(orders.map(o => ({ id: o.id, status: o.status, items: o.orderItems ?? [] })), recipes, sortedStock,bakedTotals), [orders, recipes, sortedStock,bakedTotals])
  const shortages = ingredientWindow(insights,'week').ingredients.filter(r=>r.shortage>0)
  const mismatchedUnits = requirements.filter(r => r.unitMismatch)
  const urgentOrders = ingredientWindow(insights,'week').orders.filter(o => {const due=new Date(o.date).getTime();return Number.isFinite(due)&&due<Date.now()+3*86400000})

  const searchTerm = search.trim().toLocaleLowerCase()
  const searchResults = useMemo(() => {
    if (!searchTerm) return []
    const results: { key: string; kind: string; title: string; detail: string; page: string }[] = []
    for (const order of orders) {
      if ([order.customer,order.id,displayOrderLabel(order.id,orderLabels),order.items,order.status,order.method,order.date].some(v => v.toLocaleLowerCase().includes(searchTerm))) results.push({key:'order-'+order.id,kind:'Order',title:order.customer,detail:displayOrderLabel(order.id,orderLabels)+' · '+order.items+' · '+order.status,page:'Customer Orders'})
    }
    for (const recipe of recipes) {
      const ingredientNames = recipe.ingredients.map(i=>stock.find(x=>x.id===i.ingredientId)?.name??'')
      if ([recipe.name,...ingredientNames].some(v=>v.toLocaleLowerCase().includes(searchTerm))) results.push({key:'recipe-'+recipe.id,kind:'Recipe',title:recipe.name,detail:recipe.yieldPieces+' pcs / batch',page:'Biscuit Recipes'})
    }
    for (const ingredient of stock) {
      if ([ingredient.name,ingredient.unit].some(v=>v.toLocaleLowerCase().includes(searchTerm))) results.push({key:'ingredient-'+ingredient.id,kind:'Ingredient',title:bilingualIngredient(ingredient.name),detail:formatQuantity(ingredient.quantity,ingredient.unit)+' in stock',page:'Ingredient Inventory'})
    }
    return results.slice(0,30)
  },[searchTerm,orders,recipes,stock,orderLabels])
  const counts = { total: orders.length, pending: orders.filter(o => o.status === 'Pending').length, progress: orders.filter(o => o.status === 'In Progress').length, completed: orders.filter(o => o.status === 'Completed').length }

  async function addOrder(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if(!client||!user||!isAdmin||!numberingReady){setCloudError('Run the permanent order numbering SQL migration before creating drafts.');return}
    const data=new FormData(e.currentTarget)
    const customer=String(data.get('customer')||'New customer').trim()
    const items=data.getAll('item').map(String)
    if(items.length===0){window.alert('Select at least one biscuit.');return}
    const orderItems=items.map(item=>({recipeId:recipes.find(r=>r.name===item)?.id??'',cans:Number(data.get(`quantity-${item}`)||1)}))
    if(orderItems.some(i=>!i.recipeId||!Number.isInteger(i.cans)||i.cans<1)){window.alert('Select valid recipes and enter at least one whole can for each.');return}
    const quantities=items.map(item=>`${item}: ${data.get(`quantity-${item}`)||1} can(s)`)
    const dueDate=String(data.get('dueDate')||'')
    const formattedDueDate=dueDate?new Date(`${dueDate}T00:00:00`).toLocaleDateString('en-US',{month:'short',day:'2-digit',year:'numeric'}):''
    if(!formattedDueDate){setCloudError('Please select a delivery date.');return}
    const newId=crypto.randomUUID()
    setBusy(true);setCloudError('')
    const {data:created,error}=await client.from('biscuit_orders').insert({
      owner_id:user.id,id:newId,customer,items:items.join(', '),qty:quantities.join(' · '),
      date:formattedDueDate,status:'Draft',method:'Pickup',shortage:false,order_items:orderItems
    }).select('id,created_at,order_number,confirmed_at,status').single()
    setBusy(false)
    if(error){setCloudError('Unable to save draft: '+error.message);return}
    const order:Order={id:newId,createdAt:created.created_at,orderNumber:null,confirmedAt:null,
      customer,items:items.join(', '),qty:quantities.join(' · '),date:formattedDueDate,
      status:'Draft',method:'Pickup',orderItems}
    previous.current.orders.set(order.id,JSON.stringify(order))
    setOrders(old=>[order,...old])
    setShowAdd(false)
    setActive('Customer Orders')
  }
  async function confirmOrder(id:string){
    if(!client||!numberingReady||confirmingOrder)return
    setConfirmingOrder(id);setCloudError('')
    try{
      const {data,error}=await client.rpc('confirm_biscuit_order',{p_order_id:id}).single()
      if(error)throw error
      if(!data||!Number.isSafeInteger(Number(data.order_number)))throw Error('Confirmation did not return an order number')
      const updated=orders.find(order=>order.id===id)
      if(updated){
        const next:Order={...updated,status:'Pending',orderNumber:Number(data.order_number),confirmedAt:data.confirmed_at}
        previous.current.orders.set(id,JSON.stringify(next))
        setOrders(old=>old.map(order=>order.id===id?next:order))
      }
    }catch(error){setCloudError('Order confirmation failed: '+(error instanceof Error?error.message:String(error)))}
    finally{setConfirmingOrder(null)}
  }

  async function acknowledgeAndDeleteOverdue(){
    if(!client||!user||!isAdmin||overdueBusy||overdueSelected.length===0)return
    const eligible=new Set(overdueList.map(order=>order.id))
    const ids=overdueSelected.filter(id=>eligible.has(id))
    if(ids.length!==overdueSelected.length||ids.length===0){
      setOverdueError(language==='zh'?'所选订单已更新，请重新选择。':'The selected orders changed. Please review the list again.')
      return
    }
    const ok=window.confirm(language==='zh'
      ?`确定永久删除选中的 ${ids.length} 笔过期订单吗？客户联系方式也会删除，订单编号不会重复使用。此操作无法撤销。`
      :`Permanently delete ${ids.length} selected overdue orders? Linked customer contacts will also be removed. Confirmed order numbers will not be reused. This cannot be undone.`)
    if(!ok)return
    setOverdueBusy(true);setOverdueError('')
    try{
      for(const id of ids){
        // Completed/cancelled orders are never eligible. Existing baking
        // allocations must not be silently erased via ON DELETE CASCADE.
        const {data:allocations,error:allocError}=await client.from('biscuit_baking_allocations')
          .select('order_id').eq('owner_id',user.id).eq('order_id',id).limit(1)
        if(allocError)throw new Error('Unable to verify baking allocations: '+allocError.message)
        if(allocations?.length)throw new Error('Cannot delete an order with allocated baked cans. Review the order first.')
        const {data:removed,error}=await client.from('biscuit_orders').delete()
          .eq('owner_id',user.id).eq('id',id).in('status',['Pending','In Progress'])
          .select('id')
        if(error)throw new Error(error.message)
        if(!removed?.length)throw new Error('Order no longer eligible for deletion. Refresh and review.')
        previous.current.orders.delete(id)
        setOrders(current=>current.filter(order=>order.id!==id))
        setGuestContacts(current=>{const next={...current};delete next[id];return next})
        setOverdueSelected(current=>current.filter(value=>value!==id))
      }
      setOverdueOpen(false)
    }catch(error){
      setOverdueError(error instanceof Error?error.message:String(error))
    }finally{setOverdueBusy(false)}
  }

  if (!client) return <div className="mx-auto mt-24 max-w-md rounded-xl border p-8"><h1 className="text-2xl font-bold">Supabase setup required</h1><p className="mt-3">Add NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY to .env.local, then restart the development server.</p></div>
  if (!authChecked) return <div className="p-10">Checking login...</div>
  if (!user) return <div className="flex min-h-screen items-center justify-center bg-[#f8f5f0] p-4 text-[#302923]"><form onSubmit={signIn} className="w-full max-w-md rounded-2xl border border-[#e7dcd2] bg-white p-7 text-[#302923] shadow-sm"><h1 className="font-serif text-2xl font-bold text-[#302923]">BiscuitFlow</h1><p className="mt-2 text-sm text-[#64574d]">Private admin login / 管理员登录</p><label className="mt-5 block text-sm font-medium text-[#45372e]">Email<input name="email" type="email" required autoComplete="email" placeholder="you@example.com" className="mt-1 block w-full rounded-lg border border-[#c8b8a9] bg-white p-3 text-base text-[#302923] caret-[#302923] placeholder:text-[#817369] outline-none focus:border-[#8e5e42] focus:ring-2 focus:ring-[#8e5e42]/25"/></label><label className="mt-4 block text-sm font-medium text-[#45372e]">Password / 密码<input name="password" type="password" required autoComplete="current-password" placeholder="Enter your password" className="mt-1 block w-full rounded-lg border border-[#c8b8a9] bg-white p-3 text-base text-[#302923] caret-[#302923] placeholder:text-[#817369] outline-none focus:border-[#8e5e42] focus:ring-2 focus:ring-[#8e5e42]/25"/></label>{cloudError&&<p role="alert" className="mt-3 text-sm font-medium text-red-700">{cloudError}</p>}<button disabled={busy} className="mt-5 w-full rounded-lg bg-[#8e5e42] p-3 font-semibold text-white disabled:opacity-60">{busy?'Signing in...':'Sign in / 登录'}</button></form></div>
  if (!roleChecked) return <div className="p-10 text-[#302923]">Checking admin permissions...</div>
  if (!isAdmin) return <div className="mx-auto mt-20 max-w-md rounded-xl border bg-white p-8 text-[#302923]"><h1 className="text-xl font-bold">Admin access only</h1><p className="mt-3 text-sm">This account is not authorized to manage BiscuitFlow.</p><a className="mt-4 inline-block rounded bg-[#8e5e42] px-4 py-2 text-sm text-white" href="/order">Customer ordering page</a><button onClick={()=>client.auth.signOut()} className="ml-3 text-sm underline">Sign out</button></div>
  if (!hydrated) return <div className="p-10">{cloudError?<div role="alert" className="text-red-700">{cloudError}<button className="ml-4 underline" onClick={()=>location.reload()}>Retry</button></div>:'Loading your cloud data / 正在读取云端资料...'}</div>
  return <div className="min-h-screen bg-[#f8f5f0] text-[#302923]">
    <aside className={`fixed inset-y-0 left-0 z-30 flex w-[250px] flex-col border-r border-[#ebe4dc] bg-[#fffdf9] px-4 py-5 transition-transform lg:translate-x-0 ${menuOpen ? 'translate-x-0' : '-translate-x-full'}`}>
      <div className="flex items-center gap-3 px-3"><div className="flex size-10 items-center justify-center rounded-xl bg-[#8e5e42] text-white shadow-sm"><Cookie /></div><div><div className="font-serif text-lg font-bold tracking-tight">BiscuitFlow</div><div className="text-[10px] font-medium uppercase tracking-[.16em] text-[#a58e7b]">{tr('Bakery operations')}</div></div></div>
      <div className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[.18em] text-[#b6a99d]">{tr('Workspace')}</div>
      <nav className="mt-3 flex flex-1 flex-col gap-1">{nav.map(({ label, icon: Icon }) => <button key={label} onClick={() => { setActive(label); setMenuOpen(false) }} className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-left text-[13px] font-medium transition-colors ${active === label ? 'bg-[#f2e8df] text-[#7d4d34]' : 'text-[#81766d] hover:bg-[#f8f2eb] hover:text-[#54473e]'}`}><Icon className="size-[17px]" / >{tr(label)}{label === 'Notifications' && <span className="ml-auto flex size-5 items-center justify-center rounded-full bg-[#bd6b48] text-[10px] font-bold text-white">3</span>}</button>)}</nav>
      <div className="rounded-2xl bg-[#f5eee7] p-3.5"><div className="flex items-center gap-2 text-xs font-semibold text-[#7d4d34]"><Sparkles className="size-4" /> {tr('Good morning, Tan')}</div><p className="mt-2 text-[11px] leading-relaxed text-[#9a887b]">{tr('You have 3 orders to prepare this week.')}</p></div>
      <div className="mt-4 flex items-center gap-3 border-t border-[#eee7df] pt-4"><div className="flex size-9 items-center justify-center rounded-full bg-[#d7b29a] text-sm font-bold text-white">MS</div><div className="min-w-0"><div className="truncate text-xs font-semibold">Tan PS.</div><div className="text-[10px] text-[#a58e7b]">Administrator</div></div><ChevronDown className="ml-auto size-4 text-[#a58e7b]" /></div>
    </aside>
    {menuOpen && <button aria-label="Close menu" onClick={() => setMenuOpen(false)} className="fixed inset-0 z-20 bg-black/20 lg:hidden" />}
    <main className="lg:ml-[250px]">
      <header className="sticky top-0 z-10 flex h-[74px] items-center justify-between border-b border-[#ebe4dc] bg-[#f8f5f0]/90 px-5 backdrop-blur-md sm:px-8"><div className="flex items-center gap-3"><button onClick={() => setMenuOpen(true)} className="rounded-lg p-2 hover:bg-white lg:hidden" aria-label="Open menu"><Menu className="size-5" /></button><div className="hidden text-sm text-[#a08e80] sm:block">{utcDate}</div><div className="sm:hidden text-sm font-semibold">{tr(active)}</div></div><div className="flex items-center gap-3"><select aria-label="Language / 语言" value={language} onChange={e => setLanguage(e.target.value as 'en' | 'zh')} className="rounded-lg border border-[#e5dbd1] bg-white px-2 py-1.5 text-xs font-semibold"><option value="en">English</option><option value="zh">简体中文</option></select><div className="relative hidden md:block"><Search className="absolute left-3 top-2.5 size-4 text-[#b3a69b]" /><input aria-label={tr("Search orders, recipes...")} value={search} onChange={e => setSearch(e.target.value)} onKeyDown={e=>{if(e.key==='Escape')setSearch('');if(e.key==='Enter'&&searchResults[0]){setActive(searchResults[0].page);setSearch('')}}} placeholder={tr("Search orders, recipes...")} className="h-9 w-56 rounded-lg border border-[#e9e1d9] bg-white pl-9 pr-8 text-xs outline-none placeholder:text-[#b8ada3] focus:border-[#bd8b6d]" />{search&&<button aria-label="Clear search" onClick={()=>setSearch('')} className="absolute right-2 top-2.5"><X className="size-4"/></button>}
    {searchTerm&&<div className="absolute right-0 top-11 z-50 max-h-80 w-[min(90vw,380px)] overflow-y-auto rounded-xl border border-[#e9e1d9] bg-white p-2 shadow-xl" role="region" aria-label="Search results">{searchResults.length===0?<p className="p-3 text-xs text-[#978a7f]">{language==='zh'?'没有找到匹配结果':'No matching results'}</p>:searchResults.map(result=><button key={result.key} onClick={()=>{setActive(result.page);setSearch('')}} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[#f7f0e9]"><span className="text-[10px] font-semibold uppercase tracking-wide text-[#a58e7b]">{result.kind==='Order'?(language==='zh'?'订单':'Order'):result.kind==='Recipe'?(language==='zh'?'配方':'Recipe'):(language==='zh'?'原材料':'Ingredient')}</span><div className="text-sm font-semibold">{result.title}</div><div className="truncate text-xs text-[#978a7f]">{result.detail}</div></button>)}</div>}
  </div><button type="button" aria-label={tr("Notifications")} title={tr("Notifications")} onClick={() => { setActive("Notifications"); setMenuOpen(false) }} className="relative rounded-lg p-2 text-[#88796d] hover:bg-white"><Bell className="size-[18px]" />{shortages.length + urgentOrders.length > 0 && <span className="absolute right-1 top-1 size-1.5 rounded-full bg-[#bd6b48]" />}</button><div className="hidden h-7 w-px bg-[#e6ded5] sm:block" /><button className="rounded-lg border border-[#e5dbd1] px-2 py-1.5 text-xs" onClick={()=>client.auth.signOut()}>Sign out / 登出</button><div className="flex size-8 items-center justify-center rounded-full bg-[#d7b29a] text-[11px] font-bold text-white">MS</div></div></header>
      <div className="mx-auto max-w-[1400px] p-5 sm:p-8">
        <div className="relative mb-5 md:hidden"><label className="mb-1 block text-xs font-semibold text-[#8e5e42]">{language==='zh'?'搜索订单、配方及原材料':'Search orders, recipes and ingredients'}</label><div className="relative"><Search className="absolute left-3 top-3 size-4 text-[#b3a69b]"/><input value={search} onChange={e=>setSearch(e.target.value)} aria-label={tr("Search orders, recipes...")} placeholder={tr("Search orders, recipes...")} className="h-10 w-full rounded-lg border border-[#e9e1d9] bg-white pl-9 pr-9 text-sm outline-none"/>{search&&<button aria-label="Clear search" onClick={()=>setSearch('')} className="absolute right-3 top-3"><X className="size-4"/></button>}</div>{searchTerm&&<div className="absolute inset-x-0 top-full z-30 mt-1 max-h-72 overflow-y-auto rounded-lg border bg-white p-2 shadow-lg">{searchResults.length?searchResults.map(result=><button key={result.key} onClick={()=>{setActive(result.page);setSearch('')}} className="block w-full rounded-lg px-3 py-2 text-left hover:bg-[#f7f0e9]"><span className="text-xs font-semibold">{result.title}</span><div className="truncate text-xs text-[#978a7f]">{result.detail}</div></button>):<p className="p-3 text-xs text-gray-500">{language==='zh'?'没有找到匹配结果':'No matching results'}</p>}</div>}</div>{cloudError&&<div role="alert" className="mb-4 rounded-lg border border-red-300 bg-red-50 p-3 text-sm text-red-800">{cloudError}</div>}
        {mismatchedUnits.length>0&&<div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900"><AlertTriangle className="mr-2 inline size-4"/><b>{language==='zh'?'配方与库存单位不一致，相关原材料需求无法计算：':'Recipe and inventory units do not match; ingredient requirements are incomplete:'}</b><ul className="ml-6 mt-2 list-disc">{mismatchedUnits.map(r=><li key={r.ingredient.id}>{r.unitMismatch}</li>)}</ul><button onClick={()=>setActive('Biscuit Recipes')} className="mt-2 font-semibold underline">{language==='zh'?'打开饼干配方并修改单位和数量':'Open Biscuit Recipes to correct units and quantities'}</button></div>}
        {active === 'Dashboard' && (shortages.length > 0 || urgentOrders.length > 0) && <div className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><AlertTriangle className="mr-2 inline size-4" / >{language==='zh'?`${shortages.length} 种原材料缺货 · ${urgentOrders.length} 笔订单即将到期。`:`${shortages.length} ingredient shortages · ${urgentOrders.length} orders due soon.`} <button className="ml-2 font-semibold underline" onClick={() => setActive('Ingredient Calculator')} >{language==='zh'?'查看原材料需求':'Review requirements'}</button></div>}
        {active === 'Dashboard' && <Dashboard counts={counts} orders={orders} recipes={recipes} stock={stock} insights={insights} orderLabels={orderLabels} onReviewOverdue={()=>{setOverdueSelected([]);setOverdueError('');setOverdueOpen(true)}} setActive={setActive} />}
        {active === 'Customer Orders' && <OrdersPage orders={orders} recipes={recipes} orderLabels={orderLabels} contacts={guestContacts} setOrders={setOrders} onConfirm={confirmOrder} confirmingOrder={confirmingOrder} numberingReady={numberingReady} onAdd={() => setShowAdd(true)} />}
        {active === 'Biscuit Recipes' && <RecipesPage recipes={recipes} setRecipes={setRecipes} stock={sortedStock} onUploadPhoto={uploadRecipePhoto} />}
        {active === 'Ingredient Inventory' && <InventoryPage stock={sortedStock} setStock={setStock} onDelete={deleteIngredient} />}
        {active === 'Ingredient Calculator' && <CalculatorPage requirements={requirements} insights={insights} orderLabels={orderLabels} onReviewOverdue={()=>{setOverdueSelected([]);setOverdueError('');setOverdueOpen(true)}} onShopping={() => setActive('Shopping List')} />}
        {active === 'Shopping List' && <ShoppingPage requirements={requirements} insights={insights} orderLabels={orderLabels} onReviewOverdue={()=>{setOverdueSelected([]);setOverdueError('');setOverdueOpen(true)}} stock={sortedStock} onReceive={receiveIngredient} shoppingItems={shoppingItems} setShoppingItems={setShoppingItems} />}
        {active === 'Production Planning' && <PlanningPage orders={orders} recipes={recipes} requirements={requirements} setActive={setActive} bakedTotals={bakedTotals} bakingEvents={bakingEvents} onRecord={recordBaking} onAdjust={adjustBakingRecord} onPreviewLegacy={previewLegacyRestore} deletingId={bakeDeletingId} saving={bakeSaving}/>}
        {active === 'Order Calendar' && <CalendarPage orders={orders} />}
        {active === 'Notifications' && <NotificationsPage orders={orders} requirements={requirements} insights={insights} orderLabels={orderLabels} productionRemaining={productionRemaining} onNavigate={setActive} />}
        {active === 'Settings' && <SettingsPage />}
      </div>
    </main>
    {overdueOpen&&<div role="presentation" className="fixed inset-0 z-[65] flex items-center justify-center bg-black/35 p-2 sm:p-4">
     <section role="dialog" aria-modal="true" aria-labelledby="overdue-order-title" className="flex max-h-[calc(100dvh-1rem)] w-full max-w-2xl min-h-0 flex-col overflow-hidden rounded-2xl bg-[#fffdf9] shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
      <div className="flex shrink-0 items-start justify-between gap-3 border-b border-[#eadccc] px-4 py-4 sm:px-6">
       <div><h2 id="overdue-order-title" className="font-serif text-xl font-bold text-[#693f2e]">{language==='zh'?'逾期订单提醒':'Overdue order alert'}</h2>
        <p className="mt-1 text-sm text-[#826d5f]">{language==='zh'?'仅列出交货日已过、但仍待处理或制作中的订单。请选择要确认并永久删除的订单。':'Review orders past their delivery date that are still Pending or In Progress. Select orders only if you intend to permanently delete them.'}</p></div>
       <button type="button" disabled={overdueBusy} onClick={()=>setOverdueOpen(false)} aria-label="Close" className="shrink-0 rounded-lg border border-[#e5d6c7] p-2 text-[#735743]"><X className="size-5"/></button>
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 py-4 sm:px-6" style={{scrollbarColor:'#c7a287 #f8eee6',scrollbarWidth:'thin'}}>
       {overdueList.length===0?<div className="rounded-xl border border-[#e6d8c9] bg-[#f8f1e9] p-5 text-sm text-[#675344]">{language==='zh'?'目前没有需要处理的逾期订单。':'No overdue orders need your attention.'}</div>:overdueList.map(order=><label key={order.id} className="flex cursor-pointer items-start gap-3 rounded-xl border border-[#e5d6c7] bg-white p-4 hover:bg-[#fcf6ef]">
        <input type="checkbox" className="peer sr-only" checked={overdueSelected.includes(order.id)} disabled={overdueBusy} onChange={e=>setOverdueSelected(current=>e.target.checked?[...current,order.id]:current.filter(id=>id!==order.id))}/>
        <span className="mt-0.5 flex size-5 shrink-0 items-center justify-center rounded border-2 border-[#bb9378] bg-[#fbf1e7] text-[#fbf1e7] peer-checked:border-[#8e5e42] peer-checked:bg-[#8e5e42] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#8e5e42]"><Check className="size-3.5"/></span>
        <span className="min-w-0 flex-1 text-sm"><span className="flex flex-wrap justify-between gap-2"><b className="text-[#6f4531]">{displayOrderLabel(order.id,orderLabels)} · {order.customer}</b><b className="text-red-700">{order.date}</b></span>
         <span className="mt-1 block break-words text-[#6e6055]">{order.items}</span>
         <span className="mt-1 block break-words text-xs text-[#88766a]">{order.qty} · {order.status==='In Progress'?(language==='zh'?'制作中':'In Progress'):(language==='zh'?'待处理':'Pending')}</span>
        </span>
       </label>)}
       <p className="text-xs leading-relaxed text-[#98554c]">{language==='zh'?'注意：永久删除会同时删除关联的客户联系方式；如已有烘焙分配，系统会阻止删除。已确认的订单编号不会重新使用。':'Warning: permanent deletion also removes linked customer contact information. Orders with baking allocations cannot be deleted. Confirmed order numbers are never reused.'}</p>
       {overdueError&&<p role="alert" className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{overdueError}</p>}
      </div>
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-3 border-t border-[#eadccc] px-4 py-4 sm:px-6">
       <span className="text-xs text-[#7b685c]">{overdueSelected.length} {language==='zh'?'笔已选择':'selected'}</span>
       <div className="flex flex-wrap gap-2"><button type="button" disabled={overdueBusy} onClick={()=>setOverdueOpen(false)} className="rounded-lg border border-[#e2cfbc] px-4 py-2.5 text-sm">{language==='zh'?'关闭':'Close'}</button>
        <button type="button" disabled={overdueBusy||overdueSelected.length===0} onClick={()=>void acknowledgeAndDeleteOverdue()} className="rounded-lg bg-[#9a4c3d] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{overdueBusy?(language==='zh'?'处理中…':'Processing…'):(language==='zh'?'确认并永久删除':'Acknowledge & delete')}</button>
       </div>
      </div>
     </section>
    </div>}
    {showAdd && <div role="presentation" className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-2 sm:p-4">
      <form role="dialog" aria-modal="true" aria-labelledby="new-order-title" onSubmit={addOrder} className="flex max-h-[calc(100dvh-1rem)] w-full max-w-xl min-h-0 flex-col overflow-hidden rounded-2xl bg-[#fffdf9] shadow-2xl sm:max-h-[calc(100dvh-2rem)]">
       <div className="flex shrink-0 items-start justify-between gap-4 border-b border-[#eee2d7] px-4 py-4 sm:px-6">
        <div><h2 id="new-order-title" className="font-serif text-xl font-bold">{language==='zh'?'新增草稿订单':'New draft order'}</h2><p className="mt-1 text-xs text-[#a08e80]">{language==='zh'?'选择饼干、数量及交货日期。确认前不会占用订单编号。':'Choose biscuits, quantities and a delivery date. Drafts do not consume an order number.'}</p></div>
        <button type="button" onClick={()=>setShowAdd(false)} aria-label={language==='zh'?'关闭':'Close'} className="shrink-0 rounded-lg border border-[#e5dbd1] bg-white p-2 text-[#766456] hover:bg-[#f5eee7]"><X className="size-5"/></button>
       </div>
       <div className="min-h-0 flex-1 space-y-4 overflow-y-auto overscroll-contain px-4 py-4 sm:px-6" style={{scrollbarColor:'#c7a287 #f8eee6',scrollbarWidth:'thin'}}>
        <label className="block text-xs font-semibold">{tr('Customer name')}<input name="customer" required className="mt-1.5 h-10 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 text-sm outline-none focus:border-[#bd8b6d]" placeholder="e.g. Sarah Lim"/></label>
        <fieldset className="min-w-0">
         <legend className="mb-2 text-xs font-semibold">{tr('Biscuit types and quantities')} <span className="font-normal text-[#a08e80]">({language==='zh'?'选择饼干并设置罐数':'select biscuits and set can quantities'})</span></legend>
         <div className="space-y-2">
          {recipes.map(recipe=><label key={recipe.id} className="flex min-w-0 flex-wrap items-center gap-2 rounded-lg border border-[#dbc6b5] bg-[#fcf5ed] px-3 py-2 text-xs sm:flex-nowrap">
           <input name="item" value={recipe.name} type="checkbox" className="peer sr-only"/><span className="flex size-5 shrink-0 items-center justify-center rounded border-2 border-[#bf9b81] bg-[#f7e8db] text-[#f7e8db] peer-checked:border-[#8e5e42] peer-checked:bg-[#8e5e42] peer-checked:text-white peer-focus-visible:ring-2 peer-focus-visible:ring-[#8e5e42]"><Check className="size-3.5"/></span>
           <span className="min-w-[120px] flex-1 break-words">{recipe.name}</span>
           <input name={`quantity-${recipe.name}`} type="number" min="1" step="1" defaultValue="1" aria-label={`${recipe.name} cans`} className="h-9 w-20 shrink-0 rounded-md border border-[#e5dbd1] px-2 text-right text-xs outline-none focus:border-[#bd8b6d]"/>
           <span className="shrink-0 text-[#a08e80]">{language==='zh'?'罐':'cans'}</span>
          </label>)}
         </div>
        </fieldset>
        <label className="block text-xs font-semibold">{tr('Due date')}<input name="dueDate" type="date" required className="mt-1.5 h-10 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 text-sm outline-none focus:border-[#bd8b6d]"/></label>
       </div>
       <div className="flex shrink-0 justify-end gap-2 border-t border-[#eee2d7] bg-[#fffdf9] px-4 py-4 sm:px-6">
        <button type="button" onClick={()=>setShowAdd(false)} className="rounded-lg border border-[#e5dbd1] px-4 py-2.5 text-sm font-semibold">{language==='zh'?'取消':'Cancel'}</button>
        <button type="submit" disabled={busy||!numberingReady} className="rounded-lg bg-[#8e5e42] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#744832] disabled:opacity-50">{busy?(language==='zh'?'正在保存…':'Saving…'):(language==='zh'?'保存草稿':'Save draft')}</button>
       </div>
      </form>
     </div>}
  </div>
}

function PageHeading({ eyebrow, title, description, action }: { eyebrow: string; title: string; description: string; action?: React.ReactNode }) { const {tr}=useLanguage(); return <div className="mb-7 flex flex-col justify-between gap-4 sm:flex-row sm:items-end"><div><div className="mb-2 text-[10px] font-bold uppercase tracking-[.2em] text-[#b08368]">{tr(eyebrow)}</div><h1 className="font-serif text-3xl font-bold tracking-tight text-[#352a24]">{tr(title)}</h1><p className="mt-1.5 text-sm text-[#978a7f]">{tr(description)}</p></div>{action}</div> }
function Dashboard({counts,orders,recipes,stock,insights,orderLabels,onReviewOverdue,setActive}:{
 counts:Record<string,number>;orders:Order[];recipes:Recipe[];stock:StockItem[];insights:ProductionInsights;orderLabels:Record<string,string>;onReviewOverdue:()=>void;setActive:(v:string)=>void
}){
 const {tr,language}=useLanguage()
 const utcDate=useUtcDate(language)
 const nearest=ingredientWindow(insights,'week').orders
 const healthy=stock.filter(s=>s.quantity>s.minimum).length
 const low=stock.filter(s=>s.quantity<=s.minimum)
 const pct=stock.length?Math.round(healthy/stock.length*100):100
 // Guest orders have stored price snapshots. Manual/legacy orders without
 // a snapshot use current recipe prices as an estimate, not a payment record.
 const orderValue=(order:Order)=>{
  if(order.totalPrice!=null&&Number.isFinite(order.totalPrice))return order.totalPrice
  return (order.orderItems??[]).reduce((sum,item)=>{
   const recipe=recipes.find(r=>r.id===item.recipeId)
   if(!recipe)return sum
   const cans=item.cans!==undefined?Number(item.cans):Number(item.pieces??0)/getPiecesPerCan(recipe)
   return sum+(Number.isFinite(cans)?cans*(recipe.pricePerCan??0):0)
  },0)
 }
 const confirmed=orders.filter(o=>o.status==='Pending'||o.status==='In Progress'||o.status==='Completed')
 const completed=orders.filter(o=>o.status==='Completed')
 const money=(value:number)=>'RM '+value.toLocaleString('en-MY',{minimumFractionDigits:2,maximumFractionDigits:2})
 const completedValue=completed.reduce((sum,o)=>sum+orderValue(o),0)
 const confirmedValue=confirmed.reduce((sum,o)=>sum+orderValue(o),0)
 return <>
  <PageHeading eyebrow={utcDate} title={language==='zh'?'烘焙工作台':'Bakery workspace'} description={language==='zh'?'订单、生产进度和下一批原材料，一目了然。':'Orders, baking progress and what to prepare next—at a glance.'}
   action={<div className="flex flex-wrap items-center gap-2">
     <button type="button" onClick={onReviewOverdue} className="relative flex items-center gap-2 rounded-lg border border-[#dfbbaa] bg-[#fff9f3] px-3 py-2.5 text-xs font-semibold text-[#914b3d]">
      <AlertTriangle className="size-4"/>{language==='zh'?'逾期订单':'Overdue'}
      {overdueOrders(orders).length>0&&<><span aria-hidden="true" className="absolute -right-1 -top-1 size-2.5 rounded-full bg-red-600 ring-2 ring-white"/><span className="rounded-full bg-red-600 px-1.5 text-xs text-white">{overdueOrders(orders).length}</span></>}
     </button>
     <button type="button" onClick={()=>setActive('Ingredient Calculator')} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white">{language==='zh'?'准备未来7天内订单':'Prepare orders due within 7 days'}</button>
    </div>}
  />
  <ProductionDashboardPanel data={insights} language={language} orderLabels={orderLabels} onPlan={()=>setActive('Ingredient Calculator')}/>
  <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
   {([
    [language==='zh'?'全部订单':'Total orders',counts.total],
    [language==='zh'?'待处理订单':'Pending orders',counts.pending],
    [language==='zh'?'制作中':'In progress',counts.progress],
    [language==='zh'?'已完成':'Completed',counts.completed]
   ] as Array<[string,number]>).map(([label,value])=><div key={label} className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5"><div className="text-xs text-[#978a7f]">{label}</div><div className="mt-2 font-serif text-3xl font-bold">{value}</div></div>)}
  </div>
  <div className="mt-5 grid gap-5 xl:grid-cols-[1.5fr_1fr]">
   <section className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5">
    <div className="flex items-center justify-between"><div><h2 className="font-serif text-lg font-bold">{language==='zh'?'未来7日内的待交货订单':'Orders due within 7 days'}</h2><p className="text-xs text-[#978a7f]">{language==='zh'?'按交货日期先后排序':'Sorted by earliest due date'}</p></div>
     <button onClick={()=>setActive('Customer Orders')} className="text-xs font-semibold text-[#8e5e42] underline">{language==='zh'?'查看全部':'View all'}</button></div>
    <div className="mt-3 space-y-2">
    {nearest.map(o=><div key={o.id} className="flex flex-wrap justify-between gap-3 rounded-xl border border-[#efe8df] p-3 text-sm">
      <div><b>{o.customer}</b><div className="text-xs text-[#938579]">{displayOrderLabel(o.id,orderLabels)} · {orders.find(x=>x.id===o.id)?.items??''}</div></div>
      <span className="text-xs font-semibold">{o.date}</span>
    </div>)}
    {nearest.length===0&&<p className="text-sm text-[#978a7f]">{language==='zh'?'没有待处理订单。':'No outstanding orders.'}</p>}
    </div>
   </section>
   <section className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5">
    <h2 className="font-serif text-lg font-bold">{language==='zh'?'原材料库存健康度':'Ingredient inventory health'}</h2>
    <div className="mt-4 flex items-end gap-3"><b className="font-serif text-3xl">{pct}%</b><span className="pb-1 text-xs text-[#938579]">{language==='zh'?'高于最低库存量':'Above minimum stock'}</span></div>
    <div className="mt-2 h-2 overflow-hidden rounded-full bg-[#efe5db]"><div className="h-full rounded-full bg-[#8eaa78]" style={{width:`${pct}%`}}/></div>
    <p className="mt-3 text-xs text-[#867667]">{low.length} {language==='zh'?'种原材料达到或低于最低库存量':'ingredients at or below minimum stock'}</p>
    <div className="mt-3 space-y-1">{low.slice(0,3).map(i=><div key={i.id} className="flex justify-between gap-2 text-xs"><span>{bilingualIngredient(i.name)}</span><b>{formatAlertQuantity(i.quantity,i.unit)}</b></div>)}</div>
    <button onClick={()=>setActive('Ingredient Inventory')} className="mt-4 text-xs font-semibold text-[#8e5e42] underline">{language==='zh'?'查看库存':'Manage inventory'}</button>
   </section>
  </div>
  <section className="mt-5 rounded-2xl border border-[#ebe3da] bg-[#fffdf9] px-4 py-3 sm:px-5">
   <div className="flex flex-wrap items-center gap-x-8 gap-y-3">
    <div><div className="text-xs font-semibold text-[#867365]">{language==='zh'?'已完成订单金额':'Completed order value'}</div>
     <div className="mt-1 text-xl font-bold tabular-nums text-[#74513b]">{money(completedValue)}</div></div>
    <div className="h-9 w-px bg-[#e9dfd5] hidden sm:block"/>
    <div><div className="text-xs font-semibold text-[#867365]">{language==='zh'?'全部已确认订单金额':'All confirmed order value'}</div>
     <div className="mt-1 text-xl font-bold tabular-nums text-[#74513b]">{money(confirmedValue)}</div></div>
   </div>
   <p className="mt-2 text-xs text-[#96877a]">{language==='zh'?'不包括草稿及已取消订单；旧订单和手动订单按目前售价估算。此为订单金额，并不代表已收款。':'Excludes drafts and cancelled orders. Manual/older orders without saved prices are estimated using current recipe prices. Order value is not verified cash received.'}</p>
  </section>
 </>
}

function OrdersPage({orders,recipes,orderLabels,contacts,setOrders,onConfirm,confirmingOrder,numberingReady,onAdd}:{
 orders:Order[];recipes:Recipe[];orderLabels:Record<string,string>;contacts:Record<string,GuestContact>;
 setOrders:React.Dispatch<React.SetStateAction<Order[]>>;
 onConfirm:(id:string)=>Promise<void>;confirmingOrder:string|null;numberingReady:boolean;onAdd:()=>void
}){
 const {tr,language}=useLanguage()
 const [statusFilter,setStatusFilter]=useState<'All'|Status>('Pending')
 const [sortBy,setSortBy]=useState<'date'|'number'|'quantity'|'submitted'>('date')
 const [sortDirection,setSortDirection]=useState<'asc'|'desc'>('asc')
 const recipeById=useMemo(()=>new Map(recipes.map(recipe=>[recipe.id,recipe])),[recipes])
 const orderCans=(order:Order):number|null=>{
  if(!order.orderItems?.length)return null
  let total=0
  for(const item of order.orderItems){
   const cans=item.cans!==undefined?Number(item.cans):
    recipeById.has(item.recipeId)?Number(item.pieces??0)/getPiecesPerCan(recipeById.get(item.recipeId)!):NaN
   if(!Number.isFinite(cans)||cans<0)return null
   total+=cans
  }
  return total
 }
 const submittedTimestamp=(order:Order):number|null=>{
  // Guest contact's placed_at is the storefront submission time.
  // Admin-created orders use their creation time.
  for(const timestamp of [contacts[order.id]?.placed_at,order.createdAt]){
   const parsed=Date.parse(timestamp??'')
   if(Number.isFinite(parsed))return parsed
  }
  return null
 }
 const submittedDateFormat=new Intl.DateTimeFormat(language==='zh'?'zh-CN':'en-MY',{timeZone:'Asia/Kuala_Lumpur',year:'numeric',month:'short',day:'numeric'})
 const submittedTimeFormat=new Intl.DateTimeFormat(language==='zh'?'zh-CN':'en-MY',{timeZone:'Asia/Kuala_Lumpur',hour:'2-digit',minute:'2-digit',second:'2-digit',hourCycle:'h23'})
 const visibleOrders=useMemo(()=>orders.filter(o=>statusFilter==='All'||o.status===statusFilter).sort((a,b)=>{
  let left:number|null=null,right:number|null=null
  if(sortBy==='date'){
   const aa=Date.parse(a.date),bb=Date.parse(b.date)
   left=Number.isFinite(aa)?aa:null
   right=Number.isFinite(bb)?bb:null
  }else if(sortBy==='submitted'){
   left=submittedTimestamp(a);right=submittedTimestamp(b)
  }else if(sortBy==='number'){
   left=a.orderNumber??null;right=b.orderNumber??null
  }else{
   left=orderCans(a);right=orderCans(b)
  }
  // Drafts have no permanent order number, and legacy records may lack
  // parsable quantities. Always display those unknown values last.
  if(left===null&&right!==null)return 1
  if(right===null&&left!==null)return -1
  const diff=left!==null&&right!==null?left-right:0
  return (sortDirection==='asc'?diff:-diff)||a.id.localeCompare(b.id)
 }),[orders,statusFilter,sortBy,sortDirection,recipeById,contacts])
 return <>
  <PageHeading eyebrow="Workspace / Orders" title="Customer orders"
   description={language==='zh'?'先确认草稿订单，确认后才会分配永久订单编号并加入生产与采购计算。':'Review drafts first. Confirmation assigns a permanent number and adds the order to production and shopping planning.'}
   action={<button disabled={!numberingReady} onClick={onAdd} className="flex items-center justify-center gap-2 rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"><Plus className="size-4"/> {language==='zh'?'新草稿订单':'New draft order'}</button>}/>
  {!numberingReady&&<p role="alert" className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900">{language==='zh'?'请先在 Supabase SQL Editor 执行 20261129_draft_confirm_order_numbers.sql，才能使用草稿与永久编号。':'Run supabase/migrations/20261129_draft_confirm_order_numbers.sql in Supabase SQL Editor before using drafts or confirmations.'}</p>}
  <div className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-4 sm:p-5">
   <div className="mb-5 flex flex-wrap items-center gap-2">
    {(['All','Draft','Pending','In Progress','Completed','Cancelled'] as const).map(status=><button key={status} type="button" aria-pressed={statusFilter===status} onClick={()=>setStatusFilter(status)} className={`rounded-lg px-3 py-2 text-xs font-semibold transition-colors ${statusFilter===status?'bg-[#f2e8df] text-[#7d4d34]':'text-[#95877c] hover:bg-[#f8f2eb]'}`}>{status==='All'?tr('All orders'):status==='Draft'?(language==='zh'?'草稿':'Draft'):tr(status)}</button>)}
   </div>
   <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
    <span className="text-xs text-[#8a796c]">{visibleOrders.length} {language==='zh'?'笔订单':'orders'}</span>
    <div className="flex flex-wrap items-end gap-2">
     <label className="text-xs font-semibold text-[#665548]">{language==='zh'?'排序方式':'Sort by'}
      <select aria-label="Sort orders by" value={sortBy} onChange={e=>setSortBy(e.target.value as 'date'|'number'|'quantity'|'submitted')} className="mt-1 block min-w-36 rounded-lg border border-[#e5d7cb] bg-white px-3 py-2 text-sm text-[#44352a]">
       <option value="date">{language==='zh'?'交货日期':'Delivery date'}</option>
        <option value="submitted">{language==='zh'?'下单时间':'Submitted at'}</option>
       <option value="number">{language==='zh'?'订单编号':'Order number'}</option>
       <option value="quantity">{language==='zh'?'饼干总罐数':'Total biscuit cans'}</option>
      </select>
     </label>
     <button type="button" aria-label={sortDirection==='asc'?'Sort descending':'Sort ascending'} onClick={()=>setSortDirection(current=>current==='asc'?'desc':'asc')} className="rounded-lg border border-[#e5d7cb] bg-white px-3 py-2 text-sm font-semibold text-[#654b38]">
      {sortDirection==='asc'?(language==='zh'?'升序 ↑':'Ascending ↑'):(language==='zh'?'降序 ↓':'Descending ↓')}
     </button>
    </div>
   </div>
   <div className="overflow-x-auto"><table className="w-full min-w-[900px] text-left">
    <thead><tr className="border-b border-[#eee7df] text-xs font-bold text-[#857265]"><th className="pb-3">{language==='zh'?'订单编号':'Order number'}</th><th className="pb-3">{language==='zh'?'客户':'Customer'}</th><th className="pb-3">{language==='zh'?'饼干及数量':'Biscuits and quantities'}</th><th className="pb-3">{language==='zh'?'下单时间':'Submitted at'}<span className="block text-[10px] font-normal">MYT (UTC+8)</span></th><th className="pb-3 pr-3 font-bold text-[#9a3412]">{language==='zh'?'交货日期':'Due date'}</th><th className="pb-3">{language==='zh'?'状态':'Status'}</th><th className="pb-3">{language==='zh'?'操作':'Action'}</th></tr></thead>
    <tbody>{visibleOrders.map(o=>{const submitted=submittedTimestamp(o);return <tr key={o.id} className="border-b border-[#f2ece6] align-top last:border-0">
     <td className="py-4 pr-3 text-sm font-bold text-[#765039]">{displayOrderLabel(o.id,orderLabels)}</td>
     <td className="py-4 pr-3"><div className="text-sm font-semibold">{o.customer}</div><div className="text-xs text-[#928477]">{o.method}</div>{contacts[o.id]&&<div className="mt-1 max-w-48 break-words text-xs text-[#6c594d]">{contacts[o.id].phone} · {contacts[o.id].email}</div>}</td>
     <td className="py-4 pr-3 text-sm text-[#776c63]">
      {o.orderItems?.length?<div className="space-y-1.5">{o.orderItems.map((item,index)=>{
       const recipe=recipeById.get(item.recipeId)
       const cans=item.cans!==undefined?Number(item.cans):recipe?Number(item.pieces??0)/getPiecesPerCan(recipe):null
       return <div key={item.recipeId+'-'+index} className="flex flex-wrap items-baseline gap-1.5">
        <span className="font-medium text-[#594438]">{recipe?.name??(language==='zh'?'未知饼干':'Unknown biscuit')}</span>
        <span className="font-semibold text-[#8e5e42]">{cans!==null&&Number.isFinite(cans)?cans.toLocaleString(undefined,{maximumFractionDigits:2}):'—'} {language==='zh'?'罐':'cans'}</span>
       </div>
      })}</div>:<div className="space-y-1"><div>{o.items}</div><div className="text-xs text-[#8e5e42]">{o.qty}</div></div>}
     </td>
     <td className="whitespace-nowrap py-4 pr-3 text-sm font-medium">{submitted===null?'—':<time dateTime={new Date(submitted).toISOString()}><span className="block">{submittedDateFormat.format(submitted)}</span><span className="block text-xs text-[#928477]">{submittedTimeFormat.format(submitted)}</span></time>}</td>
     <td className="py-4 pr-3"><span className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-[#f5cda5] bg-[#fff1df] px-2.5 py-1.5 text-sm font-bold text-[#9a3412]"><CalendarDays className="size-3.5 shrink-0" aria-hidden="true"/>{o.date}</span></td>
     <td className="py-4 pr-3"><StatusPill status={o.status}/>{o.shortage&&<p className="mt-1 text-xs font-semibold text-[#bd6b48]">{language==='zh'?'原材料不足':'Ingredient shortage'}</p>}</td>
     <td className="py-4 text-right">
      {o.status==='Draft'?<div className="flex flex-col items-end gap-2">
       <button type="button" disabled={!numberingReady||confirmingOrder!==null} onClick={()=>void onConfirm(o.id)} className="rounded-lg bg-[#398361] px-3 py-2 text-xs font-semibold text-white disabled:opacity-50">{confirmingOrder===o.id?(language==='zh'?'确认中…':'Confirming…'):(language==='zh'?'确认并分配订单编号':'Confirm order')}</button>
       <button type="button" disabled={confirmingOrder!==null} onClick={()=>{if(window.confirm(language==='zh'?'取消此草稿？不会占用订单编号。':'Cancel this draft? It will not consume an order number.'))setOrders(prev=>prev.map(order=>order.id===o.id?{...order,status:'Cancelled'}:order))}} className="rounded-lg border px-3 py-1.5 text-xs text-[#9b5749] disabled:opacity-50">{language==='zh'?'取消草稿':'Cancel draft'}</button>
      </div>:o.status==='Cancelled'&&o.orderNumber==null?<span className="text-xs text-[#8c7a6c]">{language==='zh'?'已取消的草稿（不占编号）':'Cancelled draft (no number)'}</span>:<select aria-label={`Status for ${displayOrderLabel(o.id,orderLabels)}`} value={o.status} onChange={e=>setOrders(prev=>prev.map(order=>order.id===o.id?{...order,status:e.target.value as Status}:order))} className="rounded-md border border-[#eee5dc] bg-transparent px-2 py-2 text-xs text-[#816e60]">
       
       <option value="Pending">{tr('Pending')}</option>
       <option value="In Progress">{tr('In Progress')}</option>
       <option value="Completed">{tr('Completed')}</option>
       <option value="Cancelled">{tr('Cancelled')}</option>
      </select>}
     </td>
    </tr>})}
    {visibleOrders.length===0&&<tr><td colSpan={7} className="py-8 text-center text-sm text-[#95877c]">{tr('No orders found')}</td></tr>}
    </tbody>
   </table></div>
  </div>
 </>
}

/**
 * Preserve in-progress decimal input ("2.", "0.5") rather than converting
 * to Number on every keystroke; clear a default zero when editing begins.
 */
function RecipeNumberInput({value,onValueChange,min,step,required,placeholder,className,ariaLabel}:{
  value:number;onValueChange:(next:number)=>void;min?:number;step?:string;required?:boolean;
  placeholder?:string;className?:string;ariaLabel?:string
}){
  const [draft,setDraft]=useState<string|null>(null)
  function normalize(raw:string){return raw.replace(/^0+(?=\d)/,'')}
  return <input aria-label={ariaLabel} type="number" min={min} step={step} required={required}
    placeholder={placeholder} className={className}
    value={draft===null?(value===0?'':String(value)):draft}
    onFocus={e=>{setDraft(value===0?'':String(value));if(value!==0)e.currentTarget.select()}}
    onChange={e=>{
      const next=normalize(e.target.value)
      setDraft(next)
      if(next.trim()!==''&&Number.isFinite(Number(next)))onValueChange(Number(next))
    }}
    onBlur={()=>setDraft(null)}
  />
}

function RecipesPage({ recipes, setRecipes, stock, onUploadPhoto }: { recipes: Recipe[]; setRecipes: React.Dispatch<React.SetStateAction<Recipe[]>>; stock: StockItem[]; onUploadPhoto:(recipe:Recipe,file:File)=>Promise<string> }) { const {tr}=useLanguage();
  const [editing, setEditing] = useState<Recipe | null>(null)
  const [open, setOpen] = useState(false)
  const [name, setName] = useState('')
  const [yieldPieces, setYieldPieces] = useState(100)
  const [cansPerBatch,setCansPerBatch]=useState(1)
  const [published,setPublished]=useState(false)
  const [pricePerCan,setPricePerCan]=useState(0)
  const [imageUrl,setImageUrl]=useState('')
  const [uploading,setUploading]=useState(false)
  const [imageError,setImageError]=useState('')
  const [parts, setParts] = useState<Recipe['ingredients']>([])
  function openEditor(recipe?: Recipe) {
    setEditing(recipe ?? null); setName(recipe?.name ?? ''); setYieldPieces(recipe?.yieldPieces ?? 100);setCansPerBatch(recipe?.cansPerBatch ?? 1);setPublished(recipe?.published??false);setPricePerCan(recipe?.pricePerCan??0);setImageUrl(recipe?.imageUrl??'');setImageError('')
    setParts(recipe?.ingredients.map(i => ({...i})) ?? []); setOpen(true)
  }
  function save(e: React.FormEvent) {
    e.preventDefault()
    if (!name.trim() || yieldPieces <= 0 || !Number.isInteger(yieldPieces) || !Number.isFinite(cansPerBatch) || cansPerBatch <= 0 || Math.abs(Math.round(cansPerBatch*100)-cansPerBatch*100)>1e-8 || parts.length === 0 || parts.some(p => !p.ingredientId || p.quantity <= 0) || new Set(parts.map(p => p.ingredientId)).size !== parts.length) {
      alert('Enter a valid recipe: positive whole-number pieces, up to 2 decimal places for cans per batch, and unique ingredients with positive quantities.'); return
    }
    const mismatchedIngredient=parts.find(p=>{const st=stock.find(i=>i.id===p.ingredientId);if(!st)return true;const group=(u:Unit)=>u==='g'||u==='kg'?'mass':u==='ml'||u==='L'?'volume':'count';return group(p.unit)!==group(st.unit)})
    if(mismatchedIngredient){const st=stock.find(i=>i.id===mismatchedIngredient.ingredientId);alert(st?`Ingredient unit mismatch: ${st.name} is ${st.unit} in Inventory but ${mismatchedIngredient.unit} in this recipe. Update both the recipe unit and the quantity before saving.`:'A selected ingredient is missing from Inventory.');return}
    if(!Number.isFinite(pricePerCan)||pricePerCan<0||Math.round(pricePerCan*100)!==pricePerCan*100||(published&&pricePerCan<=0)){alert('Enter a valid price per can in RM (2 decimal places). Published biscuits must have a price greater than RM 0.');return}
    const record: Recipe = { id: editing?.id ?? crypto.randomUUID(), name: name.trim(), yieldPieces, cansPerBatch, published, pricePerCan, imageUrl, ingredients: parts }
    setRecipes(old => editing ? old.map(r => r.id === editing.id ? record : r) : [...old, record])
    setOpen(false)
  }
  return <><PageHeading eyebrow="Workspace / Recipes" title="Biscuit recipes" description="Saved recipes are used in live order ingredient calculations." action={<button onClick={() => openEditor()} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white"><Plus className="mr-2 inline size-4"/>{tr("New recipe")}</button>} />
    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{recipes.map(recipe => <div key={recipe.id} className="rounded-2xl border border-[#ebe3da] bg-white p-5">{recipe.imageUrl?<img src={recipe.imageUrl} alt={recipe.name+' jar'} className="mb-3 h-32 w-full rounded-xl bg-[#faf4ee] object-contain" loading="lazy"/>:<div className="mb-3 flex h-32 items-center justify-center rounded-xl bg-[#f8f1e8]"><Cookie className="size-8 text-[#a87556]"/></div>}<h3 className="font-serif text-lg font-bold">{recipe.name}</h3><p className="mt-2 text-xs text-[#9b8b7f]"><p className="mt-1 text-sm font-semibold text-[#8e5e42]">RM {(recipe.pricePerCan??0).toFixed(2)} / can</p>{recipe.published?<span className="text-green-700">Publicly listed · </span>:<span className="text-gray-500">Private · </span>}Yields {recipe.yieldPieces} pieces / {recipe.cansPerBatch??1} cans · {getPiecesPerCan(recipe)} pieces/can · {recipe.ingredients.length} ingredients</p><div className="mt-3 space-y-1 text-xs">{recipe.ingredients.map(i => <p key={i.ingredientId}>{bilingualIngredient(stock.find(s => s.id === i.ingredientId)?.name ?? 'Unknown ingredient')}: {i.quantity} {i.unit}</p>)}</div><button onClick={() => openEditor(recipe)} className="mt-4 rounded-lg border px-3 py-2 text-xs font-semibold">{tr("Edit recipe")}</button></div>)}</div>
    {open && <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3"><form onSubmit={save} className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-2xl bg-white p-6"><div className="flex items-center justify-between"><h2 className="font-serif text-xl font-bold">{editing ? 'Edit recipe' : 'New recipe'}</h2><button type="button" onClick={() => setOpen(false)}><X/></button></div><label className="mt-5 block text-sm">Biscuit name<input required value={name} onChange={e => setName(e.target.value)} className="mt-1 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/></label><label className="mt-3 block text-sm">Pieces per batch<RecipeNumberInput required min={1} step="1" value={yieldPieces} onValueChange={setYieldPieces} className="mt-1 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/></label><label className="mt-3 block text-sm">Cans per batch<RecipeNumberInput required min={0.01} step="0.01" value={cansPerBatch} onValueChange={setCansPerBatch} className="mt-1 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/></label><p className="mt-2 text-xs text-[#8b705a]">Example: if one batch makes 2.5 cans, two batches make 5 cans. Ingredients entered below are for one batch.</p><label className="mt-3 block text-sm font-medium">Selling price per can (RM)<RecipeNumberInput required min={0} step="0.01" value={pricePerCan} onValueChange={setPricePerCan} placeholder="e.g. 28.00" className="mt-1 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm" /></label><div className="mt-4 rounded-xl border border-[#e6d9cc] bg-[#fcf8f2] p-3">
  <p className="text-sm font-semibold">Biscuit product photo / 饼干产品图片</p>
  <p className="mt-1 text-xs text-[#866f5e]">Upload your own biscuit photo, with or without a jar (PNG, JPG or WebP, max 2 MB). The customer website displays your uploaded image without changing the biscuit or packaging.</p>
  {imageUrl&&<img src={imageUrl} alt="Recipe photo preview" className="mt-3 h-36 w-36 rounded-lg border border-[#e4d3c1] bg-white object-contain"/>}
  {editing?<label className="mt-3 block text-xs font-semibold">Choose biscuit image (PNG supported)
    <input type="file" accept="image/webp,image/jpeg,image/png" disabled={uploading} onChange={async e=>{
     const file=e.target.files?.[0];if(!file||!editing)return
     setImageError('');setUploading(true)
     try{const url=await onUploadPhoto(editing,file);setImageUrl(url)}catch(err){setImageError(err instanceof Error?err.message:'Upload failed')}finally{setUploading(false);e.target.value=''}
    }} className="mt-2 block w-full rounded-lg border border-[#e5dbd1] bg-white p-2 text-xs disabled:opacity-50"/>
   </label>:<p className="mt-2 text-xs text-[#a06644]">Save this new recipe first, then open Edit recipe to upload its photo.</p>}
  {uploading&&<p role="status" className="mt-2 text-xs text-[#8e5e42]">Uploading photo…</p>}
  {imageError&&<p role="alert" className="mt-2 text-xs text-red-700">{imageError}</p>}
  {imageUrl&&<button type="button" onClick={()=>setImageUrl('')} className="mt-2 block text-xs font-semibold text-red-700 underline">Remove photo from recipe</button>}
 </div>
 <label className="mt-3 flex items-center gap-2 text-sm"><input type="checkbox" checked={published} onChange={e=>setPublished(e.target.checked)}/>List this biscuit on the public customer ordering page</label><h3 className="mt-5 font-semibold">Ingredients per batch</h3><div className="mt-3 space-y-3">{parts.map((part,i) => <div key={i} className="flex flex-wrap gap-2"><select aria-label="Ingredient" value={part.ingredientId} onChange={e => {const found=stock.find(s => s.id === e.target.value);setParts(old=>old.map((p,j)=>j===i?{...p,ingredientId:e.target.value,unit:found?.unit??'g'}:p))}} className="rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"><option value="">{tr("Select ingredient")}</option>{stock.map(item=><option key={item.id} value={item.id}>{bilingualIngredient(item.name)}</option>)}</select><RecipeNumberInput ariaLabel="Quantity" min={0.001} step="any" value={part.quantity} onValueChange={quantity=>setParts(old=>old.map((p,j)=>j===i?{...p,quantity}:p))} className="w-24 rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/><select aria-label="Unit" value={part.unit} onChange={e=>setParts(old=>old.map((p,j)=>j===i?{...p,unit:e.target.value as Unit}:p))} className="rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm">{(['g','kg','ml','L','pcs'] as Unit[]).map(u=><option key={u}>{u}</option>)}</select><button type="button" aria-label="Remove ingredient" onClick={()=>setParts(old=>old.filter((_,j)=>j!==i))}><X className="size-4"/></button></div>)}</div><button type="button" onClick={()=>setParts(old=>[...old,{ingredientId:'',quantity:1,unit:'g'}])} className="mt-4 rounded-lg border px-3 py-2 text-xs">+ Add ingredient</button><p className="mt-3 text-xs text-[#9b8b7f]">{tr("Add ingredients in Inventory first. Units must be compatible with their inventory units.")}</p><button type="submit" disabled={uploading} className="mt-5 block w-full rounded-lg bg-[#8e5e42] py-3 font-semibold text-white disabled:opacity-50">{tr("Save recipe")}</button></form></div>}
  </>
}

/**
 * Keep the text the user is typing separate from the saved numeric value.
 * This prevents a default 0 becoming "0100" and supports decimals like 0.5.
 * The parent value is updated only when the field loses focus.
 */
function EditableStockQuantity({item,onCommit}:{item:StockItem;onCommit:(value:number)=>void}){
  const [draft,setDraft]=useState<string|null>(null)
  return <input aria-label={`Stock for ${item.name}`} type="number" step="any" min="0"
    value={draft===null?item.quantity:draft}
    onFocus={e=>{setDraft(item.quantity===0?'':String(item.quantity));if(item.quantity!==0)e.currentTarget.select()}}
    onChange={e=>setDraft(e.target.value)}
    onBlur={()=>{if(draft!==null){const n=draft.trim()===''?0:Number(draft);if(Number.isFinite(n)&&n>=0)onCommit(n)}setDraft(null)}}
    className="w-28 rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/>
}

function InventoryPage({ stock, setStock, onDelete }: { stock: StockItem[]; setStock: React.Dispatch<React.SetStateAction<StockItem[]>>; onDelete:(id:string)=>Promise<void> }) { const {tr,language}=useLanguage();
  const [deletingId,setDeletingId]=useState<string|null>(null)
  async function removeIngredient(item:StockItem){
    if(!window.confirm(language==='zh'?`确定删除原材料「${item.name}」吗？如被配方或采购清单使用，系统将阻止删除。`:`Delete ingredient "${item.name}"? Deletion is blocked if recipes or shopping items use it.`))return
    setDeletingId(item.id)
    try{await onDelete(item.id)}catch(err){window.alert(err instanceof Error?err.message:'Unable to delete ingredient')}finally{setDeletingId(null)}
  }
  const [name,setName]=useState(''); const [quantity,setQuantity]=useState(0); const [minimum,setMinimum]=useState(0); const [unit,setUnit]=useState<Unit>('g'); const [open,setOpen]=useState(false)
  function addCatalog() {
    const existing=new Set(stock.map(item=>item.name.trim().toLowerCase()))
    const additions=suggestedIngredients.filter(item=>!existing.has(item.name.toLowerCase()) && !(item.name==='Eggs' && existing.has('egg')))
    if(!additions.length){alert('All suggested ingredients already exist.');return}
    setStock(old=>[...old,...additions])
    alert(`Added ${additions.length} ingredients with 0 starting stock. Enter your actual quantities in Inventory.`)
  }
  function save(e:React.FormEvent) {e.preventDefault();if(!name.trim()||quantity<0||minimum<0||stock.some(s=>s.name.toLowerCase()===name.trim().toLowerCase())){alert('Enter a unique name and nonnegative amounts.');return}setStock(old=>[...old,{id:crypto.randomUUID(),name:name.trim(),quantity,minimum,unit}]);setOpen(false);setName('');setQuantity(0);setMinimum(0)}
  return <><PageHeading eyebrow="Workspace / Inventory" title="Ingredient inventory" description="Adjust stock here; requirements and shopping list update automatically." action={<div className="flex flex-wrap gap-2"><button onClick={addCatalog} className="rounded-lg border border-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-[#8e5e42]">Add suggested ingredients / 添加原材料清单</button><button onClick={()=>setOpen(true)} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white"><Plus className="mr-2 inline size-4"/>{tr("Add ingredient")}</button></div>}/><div className="overflow-x-auto rounded-2xl border bg-white p-5"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b text-xs"><th className="py-3">{tr("Ingredient")}</th><th>{tr("Stock")}</th><th>{tr("Minimum")}</th><th>{tr("Status")}</th><th>{tr("Update available quantity")}</th><th>{language==='zh'?'操作':'Actions'}</th></tr></thead><tbody>{stock.map(item=><tr key={item.id} className="border-b last:border-0"><td className="py-3 font-semibold">{bilingualIngredient(item.name)}</td><td>{formatQuantity(item.quantity,item.unit)}</td><td>{formatQuantity(item.minimum,item.unit)}</td><td><StatusPill status={item.quantity===0?'Out':item.quantity<item.minimum?'Low':'Good'}/></td><td><EditableStockQuantity item={item} onCommit={value=>setStock(old=>old.map(s=>s.id===item.id?{...s,quantity:value}:s))}/></td><td><button type="button" disabled={deletingId===item.id} onClick={()=>void removeIngredient(item)} aria-label={`${language==='zh'?'删除':'Delete'} ${item.name}`} className="rounded-lg border border-red-200 px-3 py-2 text-xs text-red-700 disabled:opacity-50">{deletingId===item.id?(language==='zh'?'删除中…':'Deleting…'):(language==='zh'?'删除':'Delete')}</button></td></tr>)}</tbody></table></div>
  {open&&<div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-3"><form onSubmit={save} className="w-full max-w-md space-y-3 rounded-2xl bg-white p-6"><h2 className="font-serif text-xl font-bold">{tr("Add ingredient")}</h2><input required placeholder="Ingredient name" value={name} onChange={e=>setName(e.target.value)} className="w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/><input type="number" min="0" step="any" placeholder="Available stock" value={quantity===0?"":quantity} onFocus={e=>e.currentTarget.select()} onChange={e=>setQuantity(Number(e.target.value))} className="w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/><input type="number" min="0" step="any" placeholder="Minimum stock" value={minimum===0?"":minimum} onFocus={e=>e.currentTarget.select()} onChange={e=>setMinimum(Number(e.target.value))} className="w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm"/><select value={unit} onChange={e=>setUnit(e.target.value as Unit)} className="w-full rounded-lg border border-[#e5dbd1] bg-white px-3 py-2 text-sm">{(['g','kg','ml','L','pcs'] as Unit[]).map(u=><option key={u}>{u}</option>)}</select><div className="flex justify-end gap-3"><button type="button" onClick={()=>setOpen(false)}>{tr("Cancel")}</button><button className="rounded-lg bg-[#8e5e42] px-4 py-2 text-white">{tr("Save")}</button></div></form></div>}
  </>
}

function CalculatorPage({requirements,insights,orderLabels,onShopping,onReviewOverdue}:{requirements:ReturnType<typeof calculateRequirements>;insights:ProductionInsights;orderLabels:Record<string,string>;onShopping:()=>void;onReviewOverdue:()=>void}) { const {tr,language}=useLanguage();
  const used=requirements.filter(r=>r.required>0||r.unitMismatch),missing=used.filter(r=>r.shortage>0),errors=used.filter(r=>r.unitMismatch)
  return <><OrderPurchasePlanner data={insights} language={language} orderLabels={orderLabels} onReviewOverdue={onReviewOverdue}/><PageHeading eyebrow="Workspace / Planning" title="Ingredient calculator (all orders)" description="Calculated from saved recipes and all pending or in-progress orders." action={<button onClick={onShopping} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white">{tr("View shopping list")}</button>}/><div className="rounded-2xl border bg-white p-5">{missing.length>0?<p className="mb-5 rounded-lg bg-amber-50 p-3 text-sm font-semibold text-amber-900"><AlertTriangle className="mr-2 inline size-4"/>{missing.length} {language==='zh'?'种原材料库存不足':'insufficient ingredient(s)'}</p>:<p className="mb-5 text-sm text-green-700">{errors.length>0?(language==='zh'?'部分原材料需求无法计算，请先修正配方单位。':'Some ingredient requirements cannot be calculated until recipe units are corrected.'):tr("No shortages for current orders.")}</p>}<div className="overflow-x-auto"><table className="w-full min-w-[520px] text-left text-sm"><thead><tr className="border-b"><th className="py-3">{tr("Ingredient")}</th><th>{tr("Required")}</th><th>{tr("Available")}</th><th>{tr("Shortage")}</th></tr></thead><tbody>{used.map(r=><tr key={r.ingredient.id} className="border-b last:border-0"><td className="py-3 font-semibold">{bilingualIngredient(r.ingredient.name)}</td><td>{r.unitMismatch?(language==='zh'?'单位不一致':'Unit mismatch'):formatAlertQuantity(r.required,r.ingredient.unit)}</td><td>{formatAlertQuantity(r.available,r.ingredient.unit)}</td><td className={r.shortage>0||r.unitMismatch?'font-bold text-red-700':'text-green-700'}>{r.unitMismatch?(language==='zh'?'请修改配方':'Fix recipe'):formatAlertQuantity(r.shortage,r.ingredient.unit)}</td></tr>)}</tbody></table></div></div></>
}

function ShoppingPage({requirements,insights,orderLabels,onReviewOverdue,stock,onReceive,shoppingItems,setShoppingItems}:{requirements:ReturnType<typeof calculateRequirements>;insights:ProductionInsights;orderLabels:Record<string,string>;onReviewOverdue:()=>void;stock:StockItem[];onReceive:(id:string,quantity:number,unit:Unit,shoppingId?:string)=>Promise<void>;shoppingItems:ShoppingItem[];setShoppingItems:React.Dispatch<React.SetStateAction<ShoppingItem[]>>}){
 const {language,tr}=useLanguage()
 const [ingredientId,setIngredientId]=useState('')
 const [amount,setAmount]=useState(1)
 const [receiving,setReceiving]=useState<{id:string;quantity:number;unit:Unit;shoppingId?:string}|null>(null)
 const [receivedAmount,setReceivedAmount]=useState('')
 const [receivedUnit,setReceivedUnit]=useState<Unit>('g')
 const [receiveBusy,setReceiveBusy]=useState(false)
 const [receiveError,setReceiveError]=useState('')
 const receivingIngredient=stock.find(item=>item.id===receiving?.id)
 const allowedReceiveUnits=(unit:Unit):Unit[]=>unit==='g'||unit==='kg'?['g','kg']:unit==='ml'||unit==='L'?['ml','L']:['pcs']
 function openReceive(id:string,quantity:number,unit:Unit,shoppingId?:string){
   const inventoryItem=stock.find(item=>item.id===id)
   if(!inventoryItem){window.alert(language==='zh'?'找不到原材料':'Ingredient not found');return}
   setReceiving({id,quantity,unit,shoppingId})
   setReceivedAmount(String(Number(quantity.toFixed(3))))
   setReceivedUnit(unit)
   setReceiveError('')
 }
 async function confirmReceive(e:React.FormEvent<HTMLFormElement>){
   e.preventDefault()
   if(!receiving||receiveBusy)return
   const amount=Number(receivedAmount)
   if(!Number.isFinite(amount)||amount<=0||amount>1000000){setReceiveError(language==='zh'?'请输入有效的正数（最多 1,000,000）':'Enter a valid positive amount (up to 1,000,000).');return}
   if(receivedUnit==='pcs'&&!Number.isInteger(amount)){setReceiveError(language==='zh'?'以颗计数必须输入整数':'Pieces must be a whole number.');return}
   if(!receivingIngredient||!allowedReceiveUnits(receivingIngredient.unit).includes(receivedUnit)){setReceiveError(language==='zh'?'采购单位与库存单位不兼容':'Purchased unit is not compatible with the inventory unit.');return}
   setReceiveBusy(true);setReceiveError('')
   try{await onReceive(receiving.id,amount,receivedUnit,receiving.shoppingId);setReceiving(null)}
   catch(err){setReceiveError(err instanceof Error?err.message:'Unable to receive stock')}
   finally{setReceiveBusy(false)}
 }
 const missing=requirements.filter(r=>r.shortage>0)
 const unitErrors=requirements.filter(r=>r.unitMismatch)
 const existing=stock.find(s=>s.id===ingredientId)
 const ingredientNames = new Map(stock.map(item => [item.id,item.name]))
 const sortedShoppingItems = [...shoppingItems].sort((a,b) => compareIngredientNames(ingredientNames.get(a.ingredientId) ?? 'Missing ingredient', ingredientNames.get(b.ingredientId) ?? 'Missing ingredient'))
 function addManual(e:React.FormEvent){e.preventDefault();if(!existing||!Number.isFinite(amount)||amount<=0)return
  setShoppingItems(old=>[...old,{id:crypto.randomUUID(),ingredientId:existing.id,quantity:amount,unit:existing.unit}]);setAmount(1)
 }
 async function receive(id:string,quantity:number,unit:Unit,shoppingId?:string){
   if(!Number.isFinite(quantity)||quantity<=0)return
   try{await onReceive(id,quantity,unit,shoppingId)}catch(err){alert(err instanceof Error?err.message:'Stock receive failed')}
 }
 return <><OrderPurchasePlanner data={insights} language={language} orderLabels={orderLabels} onReviewOverdue={onReviewOverdue} onReceive={openReceive}/><PageHeading eyebrow="Workspace / Inventory" title="Shopping list (all orders)" description={language==='zh'?'自动计算缺货量，可手动添加采购项目，收货后将数量加到原库存。':'Automatic shortages plus admin-added purchases. Receiving stock adds to existing inventory and recalculates warnings.'} action={<button onClick={()=>window.print()} className="rounded-lg border px-4 py-2 text-sm"><FileText className="mr-2 inline size-4"/>{tr("Print")}</button>}/>
 {unitErrors.length>0&&<div role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-4 text-sm text-red-900">{language==='zh'?'配方单位不匹配，采购清单中的部分需求暂时无法计算。请先修正配方。':'Some shopping quantities cannot be calculated because recipe units do not match ingredient inventory. Correct the recipes first.'}</div>}
 <div className="mb-5 rounded-2xl border bg-white p-5"><h2 className="mb-3 font-semibold">{language==='zh'?'手动添加采购项目':'Add an ingredient to the shopping list'}</h2><form onSubmit={addManual} className="flex flex-wrap items-end gap-3"><label className="flex-1 text-xs">{language==='zh'?'原材料':'Ingredient'}<select aria-label="Ingredient to purchase" required value={ingredientId} onChange={e=>setIngredientId(e.target.value)} className="mt-1 block w-full rounded-lg border bg-white p-2 text-sm"><option value="">{language==='zh'?'选择原材料':'Select ingredient'}</option>{stock.map(i=><option key={i.id} value={i.id}>{bilingualIngredient(i.name)}</option>)}</select></label><label className="text-xs">{language==='zh'?'数量':'Quantity'} ({existing?.unit??(language==='zh'?'单位':'unit')})<input aria-label="Purchase quantity" required type="number" min="0.001" step="any" value={amount} onChange={e=>setAmount(Number(e.target.value))} className="mt-1 block w-32 rounded-lg border bg-white p-2 text-sm"/></label><button type="submit" className="rounded-lg bg-[#8e5e42] px-4 py-2 text-sm font-semibold text-white">{language==='zh'?'添加到清单':'Add to list'}</button></form><p className="mt-2 text-xs text-gray-500">{language==='zh'?'添加采购项目不会增加库存。购买后请点击收货，将数量加入现有库存。':'Adding a shopping item does not increase stock. Use Receive after purchase to add quantities to existing inventory.'}</p></div>
 <div className="mb-5 rounded-2xl border bg-white p-5"><h2 className="mb-3 font-semibold">{language==='zh'?'自动计算的缺货原材料':'Automatically calculated shortages'} ({missing.length})</h2>{missing.length===0?<p className="text-sm text-green-700">{tr("All current ingredient requirements can be met.")}</p>:<div className="space-y-3">{missing.map(r=><div key={r.ingredient.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-200 p-4"><div><b>{bilingualIngredient(r.ingredient.name)}</b><p className="text-xs text-gray-600">{language==='zh'?'所需':'Required'} {formatAlertQuantity(r.required,r.ingredient.unit)} · {language==='zh'?'库存':'In stock'} {formatAlertQuantity(r.available,r.ingredient.unit)}</p></div><span className="font-semibold text-red-700">{language==='zh'?'仍缺少':'Still need'} {formatAlertQuantity(r.shortage,r.ingredient.unit)}</span><button onClick={()=>openReceive(r.ingredient.id,r.shortage,r.ingredient.unit)} className="rounded-lg bg-[#8e5e42] px-3 py-2 text-xs text-white">{language==='zh'?'收货入库':'Receive stock'}</button></div>)}</div>}</div>
 <div className="rounded-2xl border bg-white p-5"><h2 className="mb-3 font-semibold">{language==='zh'?'手动采购项目':'Admin shopping items'} ({shoppingItems.length})</h2>{shoppingItems.length===0?<p className="text-sm text-gray-500">{language==='zh'?'暂无手动添加的采购项目。':'No manually added shopping items.'}</p>:<div className="space-y-2">{sortedShoppingItems.map(item=>{const ingredient=stock.find(i=>i.id===item.ingredientId);const requirement=requirements.find(r=>r.ingredient.id===item.ingredientId);return <div key={item.id} className="flex flex-wrap items-center justify-between gap-3 rounded-lg border p-3"><div><b className="text-sm">{bilingualIngredient(ingredient?.name??'Missing ingredient')}</b><p className="text-xs text-gray-500">{language==='zh'?'待购买':'To buy'}: {formatQuantity(item.quantity,item.unit)} · {language==='zh'?'当前库存':'Current'}: {ingredient?formatQuantity(ingredient.quantity,ingredient.unit):(language==='zh'?'无数据':'Unavailable')}{requirement&&requirement.shortage>0?(language==='zh'?' · 仍缺少：':' · Still short: ')+formatAlertQuantity(requirement.shortage,requirement.ingredient.unit):''}</p></div><div className="flex gap-2"><button disabled={!ingredient} onClick={()=>openReceive(item.ingredientId,item.quantity,item.unit,item.id)} className="rounded-lg bg-[#8e5e42] px-3 py-2 text-xs text-white disabled:opacity-50">{language==='zh'?'收货并加入库存':'Receive + add to stock'}</button><button onClick={()=>setShoppingItems(old=>old.filter(i=>i.id!==item.id))} className="rounded-lg border px-3 py-2 text-xs">{language==='zh'?'移除':'Remove'}</button></div></div>})}</div>}</div>
 {receiving&&receivingIngredient&&<div className="fixed inset-0 z-[70] flex items-center justify-center bg-black/50 p-4">
  <form onSubmit={confirmReceive} role="dialog" aria-modal="true" aria-labelledby="receive-stock-title" className="w-full max-w-md rounded-2xl bg-white p-6 shadow-2xl">
   <div className="flex items-start justify-between gap-3"><div><h2 id="receive-stock-title" className="font-serif text-xl font-bold">{language==='zh'?'收货入库':'Receive purchased stock'}</h2><p className="mt-1 text-sm text-[#807366]">{bilingualIngredient(receivingIngredient.name)}</p></div><button type="button" disabled={receiveBusy} onClick={()=>setReceiving(null)} aria-label="Close" className="rounded-lg p-1 hover:bg-[#f6eee7]"><X className="size-5"/></button></div>
   <div className="mt-5 rounded-xl bg-[#f8f3ee] p-3 text-sm"><span className="text-[#74685e]">{language==='zh'?'建议采购量 / 缺货量':'Suggested purchase / shortage'}: </span><b>{formatAlertQuantity(receiving.quantity,receiving.unit)}</b><p className="mt-1 text-xs text-[#74685e]">{language==='zh'?'请输入你实际买到的数量，可以大于缺货量。':'Enter how much you actually bought; this can be more than the shortage.'}</p></div>
   <div className="mt-4 grid grid-cols-[1fr_auto] items-end gap-3">
    <label className="text-sm font-semibold">{language==='zh'?'实际购买数量':'Actual quantity purchased'}<input aria-label="Actual purchased quantity" type="number" step={receivedUnit==='pcs'?'1':'any'} min={receivedUnit==='pcs'?'1':'0.001'} max="1000000" autoFocus required value={receivedAmount} onChange={e=>setReceivedAmount(e.target.value)} className="mt-2 block w-full rounded-lg border border-[#dccdbf] bg-white px-3 py-2.5 text-base"/></label>
    <label className="text-sm font-semibold">{language==='zh'?'单位':'Unit'}<select aria-label="Purchased unit" value={receivedUnit} onChange={e=>setReceivedUnit(e.target.value as Unit)} className="mt-2 block rounded-lg border border-[#dccdbf] bg-white px-3 py-2.5 text-base">{allowedReceiveUnits(receivingIngredient.unit).map(unit=><option key={unit} value={unit}>{unit}</option>)}</select></label>
   </div>
   <p className="mt-3 text-xs leading-relaxed text-[#74685e]">{language==='zh'?'确认后将增加原材料库存。例：缺少 5 g 盐，购买 1 kg，则库存增加 1,000 g。':'Stock will increase by the quantity you bought. Example: 5 g salt shortage, 1 kg purchased → 1,000 g added to inventory.'}</p>
   {receiveError&&<p role="alert" className="mt-3 rounded-lg bg-red-50 p-3 text-sm text-red-800">{receiveError}</p>}
   <div className="mt-5 flex justify-end gap-2"><button type="button" disabled={receiveBusy} onClick={()=>setReceiving(null)} className="rounded-lg border px-4 py-2.5 text-sm">{language==='zh'?'取消':'Cancel'}</button><button type="submit" disabled={receiveBusy} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50">{receiveBusy?(language==='zh'?'正在入库…':'Receiving…'):(language==='zh'?'确认入库':'Confirm receipt')}</button></div>
  </form>
 </div>}
 </>
}

function PlanningPage({orders,recipes,requirements,setActive,bakedTotals,bakingEvents,onRecord,onAdjust,onPreviewLegacy,deletingId,saving}:{orders:Order[];recipes:Recipe[];requirements:ReturnType<typeof calculateRequirements>;setActive:(page:string)=>void;bakedTotals:Record<string,number>;bakingEvents:BakingEvent[];onRecord:(recipeId:string,cans:number,batchCount:number,note:string)=>Promise<void>;onAdjust:(event:BakingEvent,change:BakingAdjustment)=>Promise<void>;onPreviewLegacy:(event:BakingEvent)=>Promise<LegacyRestorePreview>;deletingId:string|null;saving:boolean}){
 const {language}=useLanguage()
 const [selectedRecipe,setSelectedRecipe]=useState('')
 const sortedRecipes=useMemo(()=>[...recipes].sort((a,b)=>compareIngredientNames(a.name,b.name)||a.id.localeCompare(b.id)),[recipes])
 const [bakedCans,setBakedCans]=useState('')
 const [bakedBatches,setBakedBatches]=useState('')
 const selectedBatchYield=recipes.find(r=>r.id===selectedRecipe)?.cansPerBatch
 const [bakingNote,setBakingNote]=useState('')
 const [saveError,setSaveError]=useState('')
 const [saveSuccess,setSaveSuccess]=useState('')
 const [deleteError,setDeleteError]=useState('')
 const [deleteSuccess,setDeleteSuccess]=useState('')
 const [adjustment,setAdjustment]=useState<{id:string;action:BakingAction}|null>(null)
 const [adjustCans,setAdjustCans]=useState('')
 const [adjustBatches,setAdjustBatches]=useState('')
 const [adjustReason,setAdjustReason]=useState('')
 const [legacyPreview,setLegacyPreview]=useState<LegacyRestorePreview|null>(null)
 const [previewLoading,setPreviewLoading]=useState(false)
 const [legacyConfirmed,setLegacyConfirmed]=useState(false)
 async function loadLegacyPreview(event:BakingEvent){
  setLegacyPreview(null);setLegacyConfirmed(false);setDeleteError('');setPreviewLoading(true)
  try{setLegacyPreview(await onPreviewLegacy(event))}
  catch(err){setDeleteError(err instanceof Error?err.message:'Unable to preview ingredients')}
  finally{setPreviewLoading(false)}
 }
 function openAdjustment(event:BakingEvent,action:BakingAction){
  setDeleteError('');setDeleteSuccess('');setAdjustment({id:event.id,action})
  setAdjustCans(action==='edit'?String(event.cans):'');setAdjustBatches(event.batchCount==null?'':String(event.batchCount));setAdjustReason('')
  setLegacyPreview(null);setLegacyConfirmed(false)
  if(action==='delete'&&!event.ingredientSnapshotAvailable)void loadLegacyPreview(event)
 }
 async function submitAdjustment(e:React.FormEvent<HTMLFormElement>,event:BakingEvent){
  e.preventDefault();if(!adjustment||saving||deletingId!==null)return
  setDeleteError('');setDeleteSuccess('')
  const action=adjustment.action
  if(action==='delete'&&!event.ingredientSnapshotAvailable&&(!legacyPreview||legacyPreview.eventId!==event.id||!legacyConfirmed))return
  try{
   await onAdjust(event,{action,cans:action==='delete'?undefined:Number(adjustCans),batches:action==='edit'?(adjustBatches===''?null:Number(adjustBatches)):undefined,reason:adjustReason,legacyPreview:action==='delete'&&!event.ingredientSnapshotAvailable?legacyPreview??undefined:undefined})
   setAdjustment(null);setLegacyPreview(null);setLegacyConfirmed(false)
   setDeleteSuccess(action==='discard'?(language==='zh'?'已记录报废，原材料库存不变。':'Damaged cans discarded; ingredients unchanged.'):action==='delete'?(language==='zh'?'错误记录已删除，原材料已恢复。':'Incorrect record deleted and ingredients restored.'):(language==='zh'?'烘焙记录已修正。':'Baking record corrected.'))
  }catch(err){setDeleteError(err instanceof Error?err.message:'Unable to adjust baking record')}
 }
 async function submitBaking(e:React.FormEvent<HTMLFormElement>){
  e.preventDefault();setSaveError('');setSaveSuccess('')
  if(saving||deletingId!==null)return
  const n=Number(bakedCans),batches=Number(bakedBatches)
  if(!selectedRecipe||!Number.isFinite(n)||n<=0||n>10000||Math.abs(n*100-Math.round(n*100))>1e-8||!Number.isSafeInteger(batches)||batches<1||batches>10000){
   setSaveError(language==='zh'?'请选择饼干，输入实际成品罐数及正整数批次数。':'Select a biscuit, enter the actual cans produced and a positive whole number of batches.');return
  }
  try{
   await onRecord(selectedRecipe,n,batches,bakingNote)
   setSaveSuccess(language==='zh'?`已保存 ${n} 罐，${batches} 批；按实际批次扣除原材料。`:`Saved ${n} cans; ingredients deducted for ${batches} batch(es).`)
   setBakedCans('');setBakedBatches('');setBakingNote('')
  }catch(err){setSaveError(err instanceof Error?err.message:'Unable to save production')}
 }
 const activeOrders=orders.filter(o=>o.status!=='Draft'&&o.status!=='Completed'&&o.status!=='Cancelled').sort((a,b)=>new Date(a.date).getTime()-new Date(b.date).getTime())
 const plans=planProduction(activeOrders.map(o=>({id:o.id,status:o.status,items:o.orderItems??[]})),recipes)
 const remaining=plans.map(p=>({...p,baked:bakedTotals[p.recipe.id]??0,remaining:Math.max(0,Math.ceil(p.cans)-(bakedTotals[p.recipe.id]??0))}))
 const short= requirements.filter(r=>r.shortage>0)
 return <><PageHeading eyebrow="Workspace / Production" title="Production planning" description={language==='zh'?'记录烘焙数量，已完成订单自动扣除，新的订单增加需求。':'Baked cans become available stock; completed orders consume cans and new orders increase demand.'} action={<button onClick={()=>setActive('Customer Orders')} className="rounded-lg bg-[#8e5e42] px-4 py-2.5 text-sm font-semibold text-white">{language==='zh'?'查看订单':'View orders'}</button>}/>
 {short.length>0&&<div className="mb-4 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-950"><AlertTriangle className="mr-2 inline size-4"/> {short.length} {language==='zh'?'种原材料库存不足，影响生产。':'ingredient shortage(s) affect production.'} <button className="ml-2 underline" onClick={()=>setActive('Shopping List')}>{language==='zh'?'打开采购清单':'Open shopping list'}</button></div>}
 <div className="mb-5 grid gap-3 sm:grid-cols-3">{[[(language==='zh'?'进行中的订单':'Active orders'),activeOrders.length],[(language==='zh'?'仍需制作（罐）':'Cans still needed'),remaining.reduce((a,p)=>a+p.remaining,0)],[(language==='zh'?'完整批次数':'Total full batches'),plans.reduce((a,p)=>a+p.batches,0)]].map(([name,value])=><div key={name} className="rounded-xl border bg-white p-4"><p className="text-xs text-[#998779]">{name}</p><p className="mt-1 text-2xl font-bold">{value}</p></div>)}</div>
 <div className="mb-5 rounded-2xl border bg-white p-5"><h2 className="font-serif text-lg font-bold">{language==='zh'?'记录已烘焙饼干':'Record baked biscuits'}</h2><p className="mt-1 text-xs text-gray-500">{language==='zh'?'烘焙记录会保存至 Supabase。实际成品罐数计入可用库存，原材料按实际制作批次数扣除，不会自动完成订单。':'Records are saved to Supabase. Actual cans are added to available production stock. Ingredients are deducted according to the number of batches baked; orders are not automatically completed.'}</p><form onSubmit={submitBaking} className="mt-4 grid gap-3 sm:grid-cols-2"><label className="text-sm sm:col-span-2">{language==='zh'?'饼干种类':'Biscuit type'}<select required value={selectedRecipe} onChange={e=>setSelectedRecipe(e.target.value)} className="mt-1 block w-full max-w-xl rounded-lg border border-[#e5dbd1] bg-white p-2.5 text-sm text-[#302923] focus:border-[#8e5e42] focus:outline-none focus:ring-2 focus:ring-[#e9d5c4]" style={{colorScheme:'light'}}><option value="" style={{backgroundColor:'#ffffff',color:'#302923'}}>{language==='zh'?'选择饼干':'Select biscuit'}</option>{sortedRecipes.map(r=><option key={r.id} value={r.id} style={{backgroundColor:'#ffffff',color:'#302923'}}>{r.name}</option>)}</select><span className="mt-1 block text-xs text-gray-500">{language==='zh'?'每批罐数':'Cans per batch'}: {recipes.find(r=>r.id===selectedRecipe)?.cansPerBatch??'—'}</span></label><label className="text-sm">{language==='zh'?'实际成品罐数':'Actual cans produced'}<input required type="number" min="0.01" max="10000" step="0.01" value={bakedCans} onChange={e=>setBakedCans(e.target.value)} className="mt-1 w-full rounded-lg border p-2" placeholder={language==='zh'?'例如 23':'e.g. 23'}/></label><label className="text-sm">{language==='zh'?'实际制作批次数':'Batches baked'}<input required type="number" min="1" max="10000" step="1" inputMode="numeric" value={bakedBatches} onChange={e=>setBakedBatches(e.target.value)} className="mt-1 w-full rounded-lg border p-2" placeholder={language==='zh'?'例如 4':'e.g. 4'}/></label>{selectedBatchYield!=null&&Number(bakedBatches)>0&&<p className="rounded-lg bg-[#f8f1e8] p-3 text-xs text-[#765039] sm:col-span-2">{language==='zh'?`预计产量：${Number((selectedBatchYield*Number(bakedBatches)).toFixed(2))} 罐 · 原材料按 ${bakedBatches} 批扣除。`:`Expected yield: ${Number((selectedBatchYield*Number(bakedBatches)).toFixed(2))} cans · ingredients deducted for ${bakedBatches} batches.`}</p>}<label className="text-sm sm:col-span-2">{language==='zh'?'备注（选填）':'Note (optional)'}<input maxLength={250} value={bakingNote} onChange={e=>setBakingNote(e.target.value)} className="mt-1 w-full rounded-lg border p-2" placeholder={language==='zh'?'早间烘焙批次':'Morning baking batch'}/></label><button type="submit" disabled={saving||deletingId!==null} className="rounded-lg bg-[#8e5e42] px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">{saving?(language==='zh'?'保存中…':'Saving...'):(language==='zh'?'记录烘焙罐数':'Record baked cans')}</button></form>{saveError&&<p role="alert" className="mt-2 text-sm text-red-700">{saveError}</p>}{saveSuccess&&<p role="status" className="mt-2 text-sm text-green-700">{saveSuccess}</p>}</div>
 <div className="rounded-2xl border bg-white p-5"><h2 className="font-serif text-lg font-bold">{language==='zh'?'按饼干种类查看生产进度':'Production by biscuit type'}</h2><p className="mb-4 mt-1 text-xs text-[#96877b]">{language==='zh'?'生产批次向上取整以便规划；原材料需求按实际所需片数计算。':'Batches are rounded up for planning; ingredient demand is calculated from exact pieces required, not full rounded batches.'}</p>{plans.length===0?<p className="py-6 text-sm text-gray-500">{language==='zh'?'目前没有待生产的订单。':'No active orders to produce.'}</p>:<div className="space-y-3">{remaining.map(p=><div key={p.recipe.id} className="rounded-xl border p-4"><p className="font-semibold">{p.recipe.name}</p><p className="mt-1 text-sm">{language==='zh'?'订单需求':'Ordered'}: {p.cans} {language==='zh'?'罐':'cans'} · {language==='zh'?'已烘焙库存':'Available baked'}: {p.baked} {language==='zh'?'罐':'cans'} · <b className={p.remaining>0?'text-amber-700':'text-green-700'}>{language==='zh'?'仍需制作':'Still needed'}: {p.remaining} {language==='zh'?'罐':'cans'}</b></p><p className="text-xs text-gray-500">{p.pieces} {language==='zh'?'片':'pcs'} · {p.batches} {language==='zh'?'个预计批次':'full batch(es) estimated for demand'}</p><p className="mt-1 text-xs text-gray-500">{p.recipe.yieldPieces} {language==='zh'?'片':'pcs'} / {p.recipe.cansPerBatch??1} {language==='zh'?'罐／完整批次':'cans per full batch'}</p></div>)}</div>}</div>
 <div className="mt-5 rounded-2xl border bg-white p-5">
  <h2 className="font-serif text-lg font-bold">{language==='zh'?'烘焙记录':'Baking records'}</h2>
  <p className="mb-4 mt-1 text-sm text-[#806f62]">{language==='zh'?'修正错误数量、记录损坏报废，或删除错误记录并恢复原材料。报废只减少成品库存；原材料按实际制作批次计算。已完成订单占用的罐数受到保护。':'Edit incorrect quantities, discard damaged cans, or delete an erroneous record and restore ingredients. Discards reduce finished stock only; ingredients are based on batches baked. Cans allocated to completed orders are protected.'}</p>
  {deleteError&&<p role="alert" className="mb-3 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800">{deleteError}</p>}
  {deleteSuccess&&<p role="status" className="mb-3 rounded-lg bg-green-50 p-3 text-sm text-green-800">{deleteSuccess}</p>}
  {bakingEvents.length===0?<p className="text-sm text-gray-500">{language==='zh'?'尚无烘焙记录。':'No baking recorded yet.'}</p>
  :<div className="space-y-3">
   {bakingEvents.map(e=><div key={e.id} className="rounded-xl border border-[#eee3d8] p-3 text-sm">
    <p className="font-semibold">{recipes.find(r=>r.id===e.recipeId)?.name??(language==='zh'?'未知饼干':'Unknown biscuit')}</p>
    <p className="mt-1">{language==='zh'?'实际成品':'Produced'}: <b>{e.cans} {language==='zh'?'罐':'cans'}</b> · {e.batchCount===null?(language==='zh'?'批次未记录':'Batches not recorded'):<b>{e.batchCount} {language==='zh'?'批':'batch(es)'}</b>}</p>
    {e.discardedCans>0&&<p className="mt-1 text-amber-800">{language==='zh'?'已报废':'Discarded'}: {e.discardedCans} · {language==='zh'?'未报废成品':'Undiscarded cans'}: {Number((e.cans-e.discardedCans).toFixed(2))}</p>}
    <p className="mt-1 text-xs text-gray-500">{new Date(e.bakedAt).toLocaleString()}{e.note&&<span className="break-words"> · {e.note}</span>}</p>
    {e.discardLog.length>0&&<details className="mt-2 text-xs text-[#806f62]"><summary className="cursor-pointer">{language==='zh'?'报废记录':'Discard history'}</summary>{e.discardLog.map((d,i)=><p key={i} className="mt-1 break-words">{d.cans} {language==='zh'?'罐':'cans'} · {new Date(d.at).toLocaleString()}{d.reason?' · '+d.reason:''}</p>)}</details>}
    {!e.ingredientSnapshotAvailable&&<p className="mt-2 text-xs text-amber-800">{language==='zh'?'旧记录无原始扣料明细。若已记录批次，可在确认配方未变且已扣料后，按当前配方预览并恢复；否则无法自动恢复。':'Older record: no original ingredient snapshot. If batches are recorded, you can review and restore using the current recipe only if it is unchanged and ingredients were deducted. Otherwise automatic restoration is unavailable.'}</p>}
    <div className="mt-3 flex flex-wrap gap-2">
     <button type="button" disabled={saving||deletingId!==null||previewLoading} onClick={()=>openAdjustment(e,'edit')} className="rounded-lg border border-[#d8c5b4] px-3 py-2 text-xs font-semibold text-[#765039] hover:bg-[#f8f1e8] disabled:opacity-50">{language==='zh'?'编辑记录':'Edit record'}</button>
     <button type="button" disabled={saving||deletingId!==null||previewLoading||e.cans<=e.discardedCans} onClick={()=>openAdjustment(e,'discard')} className="rounded-lg border border-amber-300 px-3 py-2 text-xs font-semibold text-amber-800 hover:bg-amber-50 disabled:opacity-50">{language==='zh'?'报废损坏罐数':'Discard damaged cans'}</button>
     <button type="button" disabled={saving||deletingId!==null||previewLoading||(!e.ingredientSnapshotAvailable&&e.batchCount===null)} onClick={()=>openAdjustment(e,'delete')} className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-50">{language==='zh'?'删除并恢复原材料':'Delete & restore ingredients'}</button>
    </div>
    {adjustment?.id===e.id&&<form onSubmit={ev=>void submitAdjustment(ev,e)} className="mt-3 grid gap-3 rounded-lg border bg-[#faf7f2] p-3 sm:grid-cols-2">
     {adjustment.action==='edit'&&<>
      <p className="text-xs text-[#765039] sm:col-span-2">{language==='zh'?'仅修改罐数不影响原材料；修改批次只调整批次差额。':'Changing only cans does not affect ingredients; changing batches adjusts ingredients by the batch difference.'}</p>
      <label className="text-sm">{language==='zh'?'实际成品罐数':'Actual cans produced'}<input required type="number" min={Math.max(0.01,e.discardedCans)} max="10000" step="0.01" value={adjustCans} onChange={ev=>setAdjustCans(ev.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2"/></label>
      <label className="text-sm">{language==='zh'?'实际制作批次数':'Batches baked'}<input required={e.ingredientSnapshotAvailable} disabled={!e.ingredientSnapshotAvailable} type="number" min="1" max="10000" step="1" value={adjustBatches} onChange={ev=>setAdjustBatches(ev.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2 disabled:opacity-50"/></label>
     </>}
     {adjustment.action==='discard'&&<>
      <p className="text-xs text-amber-800 sm:col-span-2">{language==='zh'?'只扣除报废成品罐数，不恢复原材料，也不改变原始产量和批次。':'Only damaged finished cans are removed from stock. Ingredients, original yield and batch count stay unchanged.'}</p>
      <label className="text-sm">{language==='zh'?'报废罐数':'Cans to discard'}<input required type="number" min="0.01" max={Number((e.cans-e.discardedCans).toFixed(2))} step="0.01" value={adjustCans} onChange={ev=>setAdjustCans(ev.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2"/></label>
      <label className="text-sm">{language==='zh'?'报废原因（选填）':'Reason (optional)'}<input maxLength={250} value={adjustReason} onChange={ev=>setAdjustReason(ev.target.value)} className="mt-1 w-full rounded-lg border bg-white p-2" placeholder={language==='zh'?'例如：损坏':'e.g. damaged'}/></label>
     </>}
     {adjustment.action==='delete'&&<>
      <p className="text-sm text-red-800 sm:col-span-2">{language==='zh'?'仅用于误录或测试记录。删除不可撤销；真实损坏请使用报废。':'Use only for incorrect or test records. Deletion cannot be undone; use Discard for genuine damaged cans.'}</p>
      {e.ingredientSnapshotAvailable?<p className="text-sm text-[#765039] sm:col-span-2">{language==='zh'?'按原始扣料记录恢复原材料。':'Ingredients will be restored from the original deduction details.'}</p>:<div className="space-y-3 rounded-lg border border-amber-200 bg-amber-50 p-3 sm:col-span-2">
       <p className="text-sm font-semibold text-amber-950">{language==='zh'?'旧记录恢复预览（按当前配方）':'Legacy restoration preview (current recipe)'}</p>
       {previewLoading?<p className="text-sm">{language==='zh'?'正在计算…':'Calculating…'}</p>:legacyPreview&&legacyPreview.eventId===e.id?<><p className="text-sm">{language==='zh'?'制作批次':'Batches'}: <b>{legacyPreview.batches}</b> · {language==='zh'?'将移除成品罐数':'Cans to remove'}: <b>{Number((legacyPreview.cans-legacyPreview.discardedCans).toFixed(2))}</b></p>
        <ul className="divide-y divide-amber-200">{legacyPreview.ingredients.map((item,i)=><li key={item.ingredientId+'-'+i} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm"><span className="min-w-0 break-words">{item.name}</span><b className="text-green-800">+{item.quantity} {item.unit}</b></li>)}</ul>
        <label className="flex items-start gap-2 text-sm text-amber-950"><input type="checkbox" className="mt-1 shrink-0" checked={legacyConfirmed} onChange={ev=>setLegacyConfirmed(ev.target.checked)} required/><span>{language==='zh'?'我确认原配方未变、原材料确已扣除，且同意以上恢复数量。':'I confirm the original recipe is unchanged, these ingredients were deducted, and the restoration quantities above are correct.'}</span></label>
       </>:<button type="button" onClick={()=>void loadLegacyPreview(e)} className="rounded-lg border border-amber-300 bg-white px-3 py-2 text-xs font-semibold">{language==='zh'?'重新计算预览':'Retry preview'}</button>}
      </div>}
     </>}
     <div className="flex flex-wrap gap-2 sm:col-span-2">
      <button type="submit" disabled={saving||deletingId!==null||previewLoading||(adjustment.action==='delete'&&!e.ingredientSnapshotAvailable&&(!legacyPreview||legacyPreview.eventId!==e.id||!legacyConfirmed))} className={`rounded-lg px-3 py-2 text-xs font-semibold text-white disabled:opacity-50 ${adjustment.action==='delete'?'bg-red-700':'bg-[#8e5e42]'}`}>{deletingId===e.id?(language==='zh'?'保存中…':'Saving…'):adjustment.action==='delete'?(language==='zh'?'确认删除并恢复':'Confirm delete & restore'):adjustment.action==='discard'?(language==='zh'?'确认报废':'Confirm discard'):(language==='zh'?'保存修改':'Save changes')}</button>
      <button type="button" disabled={deletingId!==null||previewLoading} onClick={()=>{setAdjustment(null);setLegacyPreview(null);setLegacyConfirmed(false)}} className="rounded-lg border bg-white px-3 py-2 text-xs">{language==='zh'?'取消':'Cancel'}</button>
     </div>
    </form>}
   </div>)}
  </div>}
 </div>
 <div className="mt-5 rounded-2xl border bg-white p-5"><h2 className="mb-4 font-serif text-lg font-bold">{language==='zh'?'按交货日期排列的订单':'Orders by delivery deadline'}</h2>{activeOrders.length===0?<p className="text-sm text-gray-500">{language==='zh'?'没有待处理的订单。':'No upcoming jobs.'}</p>:<div className="space-y-2">{activeOrders.map(o=><div key={o.id} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border p-3"><div><b className="text-sm">{o.customer}</b><p className="text-xs text-gray-500">{o.qty} · {language==='zh'?'交货日期':'Due'} {o.date}</p></div><StatusPill status={o.status}/><button onClick={()=>setActive('Customer Orders')} className="rounded-lg border px-3 py-2 text-xs">{language==='zh'?'管理订单':'Manage order'}</button></div>)}</div>}</div></>
}
function CalendarPage({ orders }: { orders: Order[] }) {
 const today=new Date()
 const [month,setMonth]=useState(new Date(today.getFullYear(),today.getMonth(),1))
 const firstDay=new Date(month.getFullYear(),month.getMonth(),1).getDay()
 const daysInMonth=new Date(month.getFullYear(),month.getMonth()+1,0).getDate()
 const dateKey=(d:Date)=>d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0')
 const calendarOrders=orders.filter(o=>o.status!=='Draft'&&o.status!=='Cancelled'&&!Number.isNaN(new Date(o.date).getTime()))
 return <><PageHeading eyebrow="Workspace / Calendar" title="Order calendar" description="Live order deadlines. Refresh the page to retrieve newly submitted guest orders." action={<div className="flex items-center gap-2"><button onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()-1,1))} className="rounded-lg border px-3 py-2" aria-label="Previous month">‹</button><span className="px-2 text-sm font-semibold">{month.toLocaleDateString('en-US',{month:'long',year:'numeric'})}</span><button onClick={()=>setMonth(d=>new Date(d.getFullYear(),d.getMonth()+1,1))} className="rounded-lg border px-3 py-2" aria-label="Next month">›</button></div>}/>
 <div className="rounded-2xl border bg-white p-3"><div className="grid grid-cols-7 gap-1">{['Sun','Mon','Tue','Wed','Thu','Fri','Sat'].map(d=><div key={d} className="py-2 text-center text-xs font-bold text-[#827264]">{d}</div>)}{Array.from({length:firstDay},(_,i)=><div key={'blank'+i}/>)}
 {Array.from({length:daysInMonth},(_,i)=>{const d=new Date(month.getFullYear(),month.getMonth(),i+1);const dayOrders=calendarOrders.filter(o=>dateKey(new Date(o.date))===dateKey(d));return <div key={i} className="min-h-20 rounded-lg border border-[#eee5dc] p-1.5 sm:min-h-28 sm:p-2"><div className="text-xs font-semibold">{i+1}</div>{dayOrders.map(o=><div key={o.id} className="mt-1 rounded bg-[#f4e7dc] p-1 text-[10px] text-[#694b38]"><div className="font-bold break-words">{o.customer}</div><div className="break-words">{o.qty}</div></div>)}</div>})}</div></div></>
}

function NotificationsPage({ orders, requirements, insights, orderLabels, productionRemaining, onNavigate }: { orders: Order[]; requirements: ReturnType<typeof calculateRequirements>; insights:ProductionInsights;orderLabels:Record<string,string>; productionRemaining:Array<{recipe:Recipe;remaining:number;baked:number;cans:number}>; onNavigate: (page:string)=>void }) {
  const {language,tr}=useLanguage()
  const [readKeys,setReadKeys]=useState<string[]>([])
  const [loaded,setLoaded]=useState(false)
  useEffect(()=>{try{const stored=localStorage.getItem('biscuitflow-read-alerts');if(stored)setReadKeys(JSON.parse(stored))}catch{}setLoaded(true)},[])
  function markRead(keys:string[]){setReadKeys(old=>{const next=Array.from(new Set([...old,...keys]));try{localStorage.setItem('biscuitflow-read-alerts',JSON.stringify(next))}catch{}return next})}
  const now=new Date()
  const notices=[
    ...productionRemaining.filter(p=>p.remaining>0).map(p=>({key:'baking:'+p.recipe.id+':'+p.remaining,title:language==='zh'?'尚需烘焙':'Baking still needed',message:language==='zh'?p.recipe.name+'：订单仍需制作 '+p.remaining+' 罐（目前可用已烘焙库存 '+p.baked+' 罐）。':p.recipe.name+': '+p.remaining+' can(s) still needed for active orders ('+p.baked+' available baked).',type:'production'})),
    ...ingredientWindow(insights,'week',now).ingredients.filter(r=>r.shortage>0).map(r=>{
      const date=r.firstAffectedOrder?.date??(language==='zh'?'待确认':'Not specified')
      const id=r.firstAffectedOrder?.id?displayOrderLabel(r.firstAffectedOrder.id,orderLabels):''
      return {key:'stock:'+r.ingredient.id+':'+r.shortage.toFixed(3)+':'+date,
        title:language==='zh'?'按订单计算的原材料缺货':'Order-based ingredient shortage',
        message:language==='zh'?
          bilingualIngredient(r.ingredient.name)+'：未来7日内 '+r.orders.length+' 笔订单需要，尚缺 '+formatAlertQuantity(r.shortage,r.ingredient.unit)+'。最早受影响订单 '+id+' 的交货日期：'+date+'。':
          bilingualIngredient(r.ingredient.name)+': needed by '+r.orders.length+' order(s) due within 7 days. Short by '+formatAlertQuantity(r.shortage,r.ingredient.unit)+'. Earliest affected delivery: '+date+' ('+id+').',
        type:'stock'}
    }),
    ...orders.filter(o=>o.status!=='Draft'&&o.status!=='Completed'&&o.status!=='Cancelled').flatMap(o=>{
      const deadline=new Date(o.date)
      if(Number.isNaN(deadline.getTime()))return []
      const days=Math.ceil((new Date(deadline.getFullYear(),deadline.getMonth(),deadline.getDate()).getTime()-new Date(now.getFullYear(),now.getMonth(),now.getDate()).getTime())/86400000)
      if(days<0||days>3)return []
      const due=days<0?(language==='zh'?'已逾期':'Overdue'):days===0?(language==='zh'?'今日到期':'Due today'):(language==='zh'?days+' 天后到期':'Due in '+days+' day(s)')
      return [{key:'due:'+o.id+':'+days,title:due,message:o.customer+' · '+o.items+' · '+o.date,type:'order'}]
    })
  ]
  return <><PageHeading eyebrow="Workspace / Alerts" title="Notifications" description={language==='zh'?'根据当前订单与库存计算的提醒。':'Alerts calculated from your current orders and ingredient stock.'} action={<button onClick={()=>markRead(notices.map(n=>n.key))} className="text-xs font-semibold text-[#98644a]">{tr("Mark all as read")}</button>}/>
  {notices.length===0?<div className="rounded-2xl border border-[#ebe3da] bg-white p-8 text-center text-sm text-[#81766d]">{language==='zh'?'目前没有库存不足或临近期限的订单提醒。':'No shortages or upcoming deadline alerts.'}</div>:<div className="flex flex-col gap-3">{notices.map(n=><div key={n.key} className="flex items-start gap-4 rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5"><div className="rounded-xl bg-[#fff0df] p-2.5 text-[#ba762b]">{n.type==='stock'?<AlertTriangle className="size-4"/>:<Clock3 className="size-4"/>}</div><div className="flex-1"><h3 className="text-sm font-semibold">{n.title}{loaded&&!readKeys.includes(n.key)&&<span className="ml-2 inline-block size-2 rounded-full bg-[#bd6b48]"/>}</h3><p className="mt-1.5 text-xs text-[#8f8176]">{n.message}</p><button onClick={()=>onNavigate(n.type==='stock'?'Ingredient Calculator':n.type==='production'?'Production Planning':'Customer Orders')} className="mt-2 text-xs font-semibold text-[#8e5e42] underline">{language==='zh'?'查看详情':'View details'}</button></div><button type="button" aria-label={language==='zh'?'标为已读':'Mark as read'} title={language==='zh'?'标为已读':'Mark as read'} onClick={()=>markRead([n.key])} className="rounded p-2 text-[#aa9b8f] hover:bg-[#f8f2eb]"><Check className="size-4"/></button></div>)}</div>}</>
}

function SettingsPage() { const {tr}=useLanguage(); return <><PageHeading eyebrow="Workspace / Preferences" title="Settings" description="Tune BiscuitFlow to match the way your bakery works." /><div className="grid gap-6 xl:grid-cols-2"><div className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5"><h2 className="font-serif text-lg font-bold">{tr("Business profile")}</h2><p className="mt-1 text-xs text-[#a29285]">The details customers see on your order records.</p><div className="mt-5 flex flex-col gap-4"><label className="text-xs font-semibold">{tr("Business name")}<input defaultValue="Tan&apos;s Home Bakery" className="mt-1.5 h-10 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 text-sm" /></label><label className="text-xs font-semibold">{tr("Currency")}<select defaultValue="MYR" className="mt-1.5 h-10 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 text-sm"><option>MYR — Malaysian Ringgit</option><option>USD — US Dollar</option></select></label></div></div><div className="rounded-2xl border border-[#ebe3da] bg-[#fffdf9] p-5"><h2 className="font-serif text-lg font-bold">{tr("Deadline reminders")}</h2><p className="mt-1 text-xs text-[#a29285]">Choose when BiscuitFlow should call attention to orders.</p><div className="mt-5 flex flex-col gap-4"><label className="text-xs font-semibold">Due soon threshold<select defaultValue="3 days" className="mt-1.5 h-10 w-full rounded-lg border border-[#e5dbd1] bg-white px-3 text-sm"><option>3 days before</option><option>5 days before</option><option>7 days before</option></select></label><label className="flex items-center justify-between rounded-xl bg-[#f7f0e9] p-3.5 text-xs font-semibold">Show low stock warnings <input type="checkbox" defaultChecked className="size-4 accent-[#8e5e42]" /></label></div></div></div></> }
