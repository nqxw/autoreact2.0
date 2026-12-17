(()=>{
/**
 * Autoreact 2.1.0 by sy — Endcord only.
 * fade cogs/auto.py _put_reaction_rl + _react_headers
 * Fixes: skip optimistic MESSAGE_CREATE, extract {message,optimistic},
 * late Dispatcher resolve, MessageActions.addReaction fallback,
 * stronger emoji encode, re-resolve me id, channel RL.
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[Autoreact]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var API="https://discord.com/api/v9";
var UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9266 Chrome/156.0.8078.80 Electron/42.11.11 Safari/537.36";
var SEC_CH="\"Chromium\";v=\"156\", \"Not_A Brand\";v=\"24\", \"Google Chrome\";v=\"156\"";
var BUILD=675174;
var unsubs=[];
var doneKeys={};
var doneOrder=[];
var channelRL={};
var burstDisabled=false;
var stats={reacts:0,fail:0,skip:0,seen:0};
var lastError="";
var subscribed=false;
var M={React:null,RN:null,Forms:null,Auth:null,Dispatcher:null,UserStore:null,MessageActions:null};

function keep(u){if(typeof u==="function")unsubs.push(u);}
function uuid(){try{if(typeof crypto!=="undefined"&&crypto.randomUUID)return crypto.randomUUID();}catch(_e){}return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){var r=Math.random()*16|0;return(c==="x"?r:(r&0x3|0x8)).toString(16);});}

function ensure(){
  try{
    if(typeof storage.enabled!=="boolean")storage.enabled=true;
    if(typeof storage.emoji!=="string"||!String(storage.emoji).trim())storage.emoji="👍";
    if(typeof storage.mode!=="string")storage.mode="regular";
    if(typeof storage.delayMs!=="number"||!(storage.delayMs>=0)||isNaN(storage.delayMs))storage.delayMs=50;
    if(typeof storage.locale!=="string")storage.locale="en-US";
    if(typeof storage.timezone!=="string")storage.timezone="America/New_York";
    if(typeof storage.client_launch_id!=="string"||!storage.client_launch_id)storage.client_launch_id=uuid();
    if(typeof storage.launch_signature!=="string"||!storage.launch_signature)storage.launch_signature=uuid();
    if(typeof storage.client_heartbeat_session_id!=="string"||!storage.client_heartbeat_session_id)storage.client_heartbeat_session_id=uuid();
  }catch(_e){}
}

function resolveMods(){
  try{M.React=(metro.common&&metro.common.React)||fbp("useState","useEffect","createElement");}catch(_e){}
  try{M.RN=(ui.components&&ui.components.General)||(metro.common&&metro.common.ReactNative)||fbp("View","Text","ScrollView");}catch(_e2){}
  try{M.Forms=(ui.components&&ui.components.Forms)||fbp("FormSection","FormRow","FormSwitch","FormInput")||fbp("FormRow","FormSwitch");}catch(_e3){}
  try{M.Auth=fbs("AuthenticationStore")||fbp("getToken")||fbp("getToken","getId");}catch(_e4){}
  try{M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)||fbp("dispatch","subscribe")||fbp("subscribe","unsubscribe","dispatch");}catch(_e5){}
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e6){}
  try{M.MessageActions=fbp("addReaction","removeReaction")||fbp("addReaction","sendMessage")||fbp("addReaction");}catch(_e7){}
}

function getToken(){
  try{if(M.Auth&&typeof M.Auth.getToken==="function"){var t=M.Auth.getToken();if(t&&String(t).length>20)return String(t).replace(/^Bot\s+/i,"").trim();}}catch(_e){}
  try{var m=fbp("getToken");if(m&&typeof m.getToken==="function"){var t2=m.getToken();if(t2&&String(t2).length>20)return String(t2).replace(/^Bot\s+/i,"").trim();}}catch(_e2){}
  return "";
}
function meId(){
  try{if(M.UserStore&&M.UserStore.getCurrentUser){var u=M.UserStore.getCurrentUser();if(u&&u.id)return String(u.id);}}catch(_e){}
  try{var m=fbp("getCurrentUser");if(m&&m.getCurrentUser){var u2=m.getCurrentUser();if(u2&&u2.id)return String(u2.id);}}catch(_e2){}
  return "";
}
function sleep(ms){return new Promise(function(r){setTimeout(r,Math.max(0,ms|0));});}

/* fade _emoji_encode — <:name:id> / <a:name:id> → name:id then percent-encode */
function emojiEncode(emoji){
  var em=String(emoji||"").trim();
  if(!em)return "";
  var m=em.match(/^<a?:([^:>]+):(\d+)>$/);
  if(m)em=m[1]+":"+m[2];
  else if(em.charAt(0)==="<"&&em.charAt(em.length-1)===">"&&em.indexOf(":")!==-1){
    var parts=em.slice(1,-1).split(":");
    if(parts.length>=3)em=parts[parts.length-2]+":"+parts[parts.length-1];
  }
  try{return encodeURIComponent(em);}catch(_e){return em;}
}

function superProps(){
  ensure();
  return {
    os:"Windows",browser:"Discord Client",device:"",
    system_locale:storage.locale||"en-US",has_client_mods:false,
    browser_user_agent:UA,browser_version:"42.11.11",
    os_version:"10.0.19045",referrer:"",referring_domain:"",
    referrer_current:"",referring_domain_current:"",
    release_channel:"stable",client_build_number:BUILD,client_event_source:null,
    client_version:"1.0.9266",os_arch:"x64",app_arch:"x64",
    client_launch_id:storage.client_launch_id,launch_signature:storage.launch_signature,
    client_heartbeat_session_id:storage.client_heartbeat_session_id,client_app_state:"focused"
  };
}
function b64(o){var s=JSON.stringify(o);try{return btoa(unescape(encodeURIComponent(s)));}catch(_e){try{return btoa(s);}catch(_e2){return"";}}}

function reactHeaders(){
  var t=getToken();
  var pr=superProps();
  return {
    "Authorization":t||"",
    "Content-Type":"application/json",
    "Accept":"*/*",
    "Origin":"https://discord.com",
    "Referer":"https://discord.com/channels/@me",
    "User-Agent":UA,
    "X-Super-Properties":b64(pr),
    "X-Discord-Locale":pr.system_locale||"en-US",
    "X-Discord-Timezone":storage.timezone||"America/New_York",
    "X-Debug-Options":"bugReporterEnabled",
    "Sec-Ch-Ua":SEC_CH,
    "Sec-Ch-Ua-Mobile":"?0",
    "Sec-Ch-Ua-Platform":'"Windows"'
  };
}

function rememberDone(key){
  if(doneKeys[key])return;
  doneKeys[key]=1;doneOrder.push(key);
  if(doneOrder.length>4000){var drop=doneOrder.splice(0,2000);for(var i=0;i<drop.length;i++)delete doneKeys[drop[i]];}
}

function putReaction(channelId, messageId, emoji, burst){
  var token=getToken();
  if(!token)return Promise.resolve({ok:false,retry:0,error:"no token"});
  var em=emojiEncode(emoji);
  if(!em)return Promise.resolve({ok:false,retry:0,error:"bad emoji"});
  if(burst&&burstDisabled)burst=false;
  var typ=burst?1:0;
  var base=API+"/channels/"+String(channelId)+"/messages/"+String(messageId)+"/reactions/"+em+"/@me";
  var urls=[base+"?location=Message&type="+typ, base+"?type="+typ, base];
  var h=reactHeaders();
  h.Authorization=token;

  function tryUrl(i){
    if(i>=urls.length)return Promise.resolve({ok:false,retry:0,error:"all urls failed"});
    var url=urls[i];
    var run=function(){
      if(typeof fetch==="function"){
        return fetch(url,{method:"PUT",headers:h,body:""}).then(function(r){
          return r.text().then(function(txt){
            var data=null;try{data=txt?JSON.parse(txt):null;}catch(_e){}
            return {status:r.status,data:data,body:txt||""};
          });
        }).catch(function(e){return {status:0,error:String(e)};});
      }
      return new Promise(function(resolve){
        try{
          var x=new XMLHttpRequest();
          x.open("PUT",url,true);
          var k;for(k in h)if(Object.prototype.hasOwnProperty.call(h,k)&&h[k]!=="")try{x.setRequestHeader(k,h[k]);}catch(_e){}
          x.onload=function(){var data=null;try{data=x.responseText?JSON.parse(x.responseText):null;}catch(_e){}resolve({status:x.status,data:data,body:x.responseText||""});};
          x.onerror=function(){resolve({status:0,error:"network"});};
          x.send("");
        }catch(e){resolve({status:0,error:String(e)});}
      });
    };
    return run().then(function(r){
      if(r.status===200||r.status===201||r.status===204)return {ok:true,retry:0};
      if(r.status===429){
        var ra=1.5;try{if(r.data&&r.data.retry_after!=null)ra=parseFloat(r.data.retry_after)||1.5;}catch(_e){}
        return {ok:false,retry:Math.max(0.35,Math.min(ra,60))};
      }
      if(r.status===400||r.status===404)return tryUrl(i+1);
      if((r.status===401||r.status===403)&&burst){
        var body=(r.body||"").toLowerCase();
        if(body.indexOf("burst")!==-1||body.indexOf("super")!==-1||r.status===403)burstDisabled=true;
      }
      lastError="http "+r.status+" "+String(r.body||r.error||"").slice(0,80);
      return {ok:false,retry:0,error:lastError,status:r.status};
    });
  }
  return tryUrl(0);
}

/* optional MessageActions.addReaction(channelId, messageId, emoji) */
function tryMessageActions(channelId, messageId, emoji){
  try{
    if(!M.MessageActions||typeof M.MessageActions.addReaction!=="function")return Promise.resolve(null);
    var ret=M.MessageActions.addReaction(String(channelId),String(messageId),String(emoji));
    return Promise.resolve(ret).then(function(){return {ok:true,via:"actions"};}).catch(function(err){
      return {ok:false,error:String(err&&err.message||err),via:"actions"};
    });
  }catch(e){return Promise.resolve({ok:false,error:String(e),via:"actions"});}
}

async function reactOnce(channelId, messageId, emoji, mode){
  var key=String(channelId)+"|"+String(messageId)+"|"+String(emoji);
  if(doneKeys[key]){stats.skip++;return true;}
  var unlock=channelRL[channelId]||0;
  var now=Date.now()/1000;
  if(unlock>now)await sleep((unlock-now)*1000);

  /* try client action first for unicode (handles auth) */
  var ma=await tryMessageActions(channelId,messageId,emoji);
  if(ma&&ma.ok){rememberDone(key);stats.reacts++;log("react via actions");return true;}

  var burst=(mode==="super")&&!burstDisabled;
  for(var t=0;t<3;t++){
    var res=await putReaction(channelId,messageId,emoji,burst);
    if(res.ok){rememberDone(key);stats.reacts++;log("react ok",emoji,mode);return true;}
    if(res.retry>0){channelRL[channelId]=(Date.now()/1000)+res.retry;await sleep(res.retry*1000);continue;}
    if(burst){burst=false;continue;} /* super → regular */
    stats.fail++;
    if(res.error)lastError=res.error;
    break;
  }
  rememberDone(key);
  return false;
}

/* Endcord shape: { message, guildId, optimistic } */
function extractMessage(action){
  if(!action||typeof action!=="object")return null;
  if(action.optimistic===true)return null; /* local unconfirmed — wait for real */
  var m=action.message||null;
  if(!m&&action.id&&(action.channel_id||action.channelId))m=action;
  if(!m||typeof m!=="object")return null;
  if(m.optimistic===true)return null;
  var id=m.id||m.messageId;
  var channel_id=m.channel_id||m.channelId;
  if(!id||!channel_id)return null;
  var author=m.author||{};
  var author_id=author.id||m.author_id||m.authorId||"";
  return {id:String(id),channel_id:String(channel_id),author_id:String(author_id)};
}

function onMessageCreate(action){
  try{
    ensure();
    if(!storage.enabled)return;
    var msg=extractMessage(action);
    if(!msg)return;
    stats.seen++;
    var me=meId();
    if(!me){resolveMods();me=meId();}
    if(!me||msg.author_id!==me)return;
    var emoji=String(storage.emoji||"").trim();
    if(!emoji)return;
    var mode=(storage.mode==="super")?"super":"regular";
    var delay=Number(storage.delayMs);if(!(delay>=0))delay=50;
    setTimeout(function(){
      reactOnce(msg.channel_id,msg.id,emoji,mode).catch(function(e){log("react err",String(e));});
    },delay);
  }catch(e){log("onMessageCreate",String(e));}
}

function subscribe(){
  if(subscribed)return true;
  resolveMods();
  var D=M.Dispatcher;
  if(!D||typeof D.subscribe!=="function"){log("no dispatcher yet");return false;}
  try{
    var u=D.subscribe("MESSAGE_CREATE",onMessageCreate);
    if(typeof u==="function")keep(u);
    else keep(function(){try{D.unsubscribe("MESSAGE_CREATE",onMessageCreate);}catch(_e){}});
    subscribed=true;
    log("subscribed MESSAGE_CREATE");
    return true;
  }catch(e){log("subscribe",String(e));return false;}
}

function onLoad(){
  try{
    ensure();resolveMods();
    if(!subscribe()){
      setTimeout(function(){if(!subscribe())setTimeout(subscribe,2500);},800);
    }
    log("onLoad Autoreact 2.1.0",storage.emoji,storage.mode);
    toast("Autoreact 2.1 · "+(storage.enabled?"on":"off")+" · "+storage.emoji);
  }catch(e){log("onLoad",String(e));}
}
function onUnload(){
  for(var i=0;i<unsubs.length;i++){try{unsubs[i]();}catch(_e){}}
  unsubs.length=0;subscribed=false;
  log("onUnload reacts="+stats.reacts);
}

function Settings(){
  resolveMods();
  try{if(vendetta.storage&&vendetta.storage.useProxy)vendetta.storage.useProxy(storage);}catch(_e){}
  ensure();
  if(!subscribed)subscribe();
  var React=M.React,RN=M.RN,Forms=M.Forms;
  if(!React||!React.createElement)return null;
  var status=(storage.enabled?"ON":"OFF")+" · "+storage.emoji+" · "+storage.mode+" · ok "+stats.reacts+" fail "+stats.fail+" seen "+stats.seen+(lastError?" · "+lastError:"");

  if(Forms&&Forms.FormRow){
    try{
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"Autoreact 2.1",subLabel:status}));
      if(Forms.FormDivider)kids.push(React.createElement(Forms.FormDivider,null));
      if(Forms.FormSwitch){
        kids.push(React.createElement(Forms.FormRow,{
          label:"Enabled (your messages only)",
          subLabel:subscribed?"listening MESSAGE_CREATE":"dispatcher not ready — reopen settings",
          trailing:React.createElement(Forms.FormSwitch,{
            value:!!storage.enabled,
            onValueChange:function(v){try{storage.enabled=!!v;}catch(_e){}toast(v?"Autoreact on":"Autoreact off");}
          })
        }));
      }else{
        kids.push(React.createElement(Forms.FormRow,{label:storage.enabled?"Disable":"Enable",onPress:function(){storage.enabled=!storage.enabled;toast(storage.enabled?"on":"off");}}));
      }
      if(Forms.FormInput){
        kids.push(React.createElement(Forms.FormInput,{title:"Emoji (unicode or <:name:id>)",value:String(storage.emoji||""),placeholder:"👍",onChange:function(v){try{storage.emoji=String(v||"").trim()||"👍";}catch(_e){}}}));
        kids.push(React.createElement(Forms.FormInput,{title:"Mode (regular / super)",value:String(storage.mode||"regular"),placeholder:"regular",onChange:function(v){var m=String(v||"regular").toLowerCase().trim();try{storage.mode=(m==="super"||m==="burst")?"super":"regular";}catch(_e){}}}));
        kids.push(React.createElement(Forms.FormInput,{title:"Delay ms after send",value:String(storage.delayMs||50),placeholder:"50",onChange:function(v){var n=parseInt(String(v||"50").replace(/[^\d]/g,""),10);try{storage.delayMs=(n>=0&&n===n)?n:50;}catch(_e){}}}));
      }
      if(Forms.FormDivider)kids.push(React.createElement(Forms.FormDivider,null));
      kids.push(React.createElement(Forms.FormRow,{label:"Quick 👍",onPress:function(){storage.emoji="👍";storage.mode="regular";toast("👍");}}));
      kids.push(React.createElement(Forms.FormRow,{label:"Quick ❤️",onPress:function(){storage.emoji="❤️";storage.mode="regular";toast("❤️");}}));
      kids.push(React.createElement(Forms.FormRow,{label:"Resubscribe",subLabel:subscribed?"ok":"retry dispatcher",onPress:function(){subscribed=false;toast(subscribe()?"listening":"dispatcher missing");}}));
      kids.push(React.createElement(Forms.FormRow,{label:"Status",subLabel:status}));
      if(Forms.FormSection)return React.createElement(Forms.FormSection,{title:"Autoreact (fade auto.py)"},kids);
      return React.createElement(React.Fragment||"div",null,kids);
    }catch(e){log("Forms",String(e));}
  }

  if(RN&&(RN.ScrollView||RN.View)&&RN.Text){
    try{
      var Scroll=RN.ScrollView||RN.View;
      var Touch=RN.TouchableOpacity||RN.Pressable||RN.View;
      var TI=RN.TextInput;
      var rows=[];
      rows.push(React.createElement(RN.Text,{key:"h",style:{color:"#fff",fontSize:18,fontWeight:"700",margin:16}},"Autoreact 2.1"));
      rows.push(React.createElement(RN.Text,{key:"s",style:{color:"#888",marginHorizontal:16,marginBottom:12}},status));
      function field(key,label,ph,onSet){
        rows.push(React.createElement(RN.Text,{key:key+"l",style:{color:"#bbb",marginHorizontal:16,marginTop:8}},label));
        if(TI)rows.push(React.createElement(TI,{key:key+"i",value:String(storage[key]==null?"":storage[key]),placeholder:ph,placeholderTextColor:"#666",onChangeText:onSet,style:{color:"#fff",backgroundColor:"#1e1f22",marginHorizontal:16,borderRadius:8,padding:12,marginTop:4}}));
      }
      field("emoji","Emoji","👍 or <:name:id>",function(t){storage.emoji=String(t||"").trim()||"👍";});
      field("mode","Mode regular|super","regular",function(t){var m=String(t||"").toLowerCase();storage.mode=(m==="super"||m==="burst")?"super":"regular";});
      field("delayMs","Delay ms","50",function(t){var n=parseInt(String(t).replace(/[^\d]/g,""),10);storage.delayMs=(n>=0&&n===n)?n:50;});
      rows.push(React.createElement(Touch,{key:"en",onPress:function(){storage.enabled=!storage.enabled;toast(storage.enabled?"on":"off");},style:{padding:14,backgroundColor:storage.enabled?"#3BA55D":"#4e5058",marginHorizontal:16,borderRadius:8,marginTop:16}},
        React.createElement(RN.Text,{style:{color:"#fff",textAlign:"center",fontWeight:"700"}},storage.enabled?"Enabled — tap to disable":"Disabled — tap to enable")));
      rows.push(React.createElement(Touch,{key:"sub",onPress:function(){subscribed=false;toast(subscribe()?"listening":"no dispatcher");},style:{padding:14,backgroundColor:"#5865F2",marginHorizontal:16,borderRadius:8,marginTop:8}},
        React.createElement(RN.Text,{style:{color:"#fff",textAlign:"center",fontWeight:"700"}},"Resubscribe")));
      return React.createElement(Scroll,{style:{flex:1}},rows);
    }catch(e){log("RN",String(e));}
  }
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
