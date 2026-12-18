(()=>{
/**
 * Autoreact 2.2.1.1 by sy — Endcord only.
 * Working path matched to Endcord plugins/autoReact + hooks.tsx:
 *   ReactionActions.addReaction(channelId, messageId, { id, name, animated })
 *   MESSAGE_CREATE ({ message, optimistic }) — skip optimistic; self only
 * Fallback: fade PUT /reactions/{emoji}/@me with modifyself desktop headers
 */
var storage=vendetta.plugin.storage,logger=vendetta.logger,metro=vendetta.metro,ui=vendetta.ui||{};
function log(){try{var a=["[Autoreact]"];for(var i=0;i<arguments.length;i++)a.push(arguments[i]);if(logger&&logger.log)logger.log.apply(logger,a);}catch(_e){}}
function toast(m){try{if(ui.toasts&&ui.toasts.showToast)ui.toasts.showToast(String(m));}catch(_e){}log("toast:",m);}
function fbp(){try{if(metro.findByProps)return metro.findByProps.apply(metro,arguments);}catch(_e){}return null;}
function fbs(n){try{if(metro.findByStoreName)return metro.findByStoreName(n);}catch(_e){}return null;}

var API="https://discord.com/api/v9";
var UA="Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) discord/1.0.9266 Chrome/156.0.8078.80 Electron/42.11.11 Safari/537.36";
var BUILD=675174;
var unsubs=[];
var doneKeys={};
var doneOrder=[];
var channelRL={};
var burstDisabled=false;
var stats={reacts:0,fail:0,skip:0,seen:0,self:0};
var lastError="";
var lastOk="";
var subscribed=false;
var delayDraft=null;
var emojiDraft=null;
var modeDraft=null;
var M={React:null,RN:null,Forms:null,Auth:null,Dispatcher:null,UserStore:null,ReactionActions:null,HTTP:null};

function keep(u){if(typeof u==="function")unsubs.push(u);}
function uuid(){try{if(typeof crypto!=="undefined"&&crypto.randomUUID)return crypto.randomUUID();}catch(_e){}return "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g,function(c){var r=Math.random()*16|0;return(c==="x"?r:(r&0x3|0x8)).toString(16);});}

function ensure(){
  try{
    if(typeof storage.enabled!=="boolean")storage.enabled=true;
    if(typeof storage.emoji!=="string"||!String(storage.emoji).trim())storage.emoji="👍";
    if(typeof storage.mode!=="string")storage.mode="regular";
    if(storage.delayMs==null||storage.delayMs==="")storage.delayMs=80; else { var _d=Number(storage.delayMs); if(!isFinite(_d)||_d<0)_d=80; storage.delayMs=_d; }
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
  try{M.Auth=fbs("AuthenticationStore")||fbp("getToken");}catch(_e4){}
  try{
    M.Dispatcher=(metro.common&&metro.common.FluxDispatcher)
      ||fbp("dispatch","subscribe")
      ||fbp("subscribe","unsubscribe","dispatch");
  }catch(_e5){}
  try{M.UserStore=fbs("UserStore")||fbp("getCurrentUser","getUser");}catch(_e6){}
  /* Endcord hooks: findByProps("addReaction","removeReaction") */
  try{
    M.ReactionActions=fbp("addReaction","removeReaction")
      ||fbp("addReaction","addReactions")
      ||fbp("addReaction");
  }catch(_e7){}
  try{M.HTTP=fbp("getAPIBaseURL","get")||fbp("put","get","post");}catch(_e8){}
  log("mods D="+!!M.Dispatcher+" RA="+!!(M.ReactionActions&&M.ReactionActions.addReaction)+" HTTP="+!!M.HTTP+" User="+!!M.UserStore);
}

function getToken(){
  try{if(M.Auth&&typeof M.Auth.getToken==="function"){var t=M.Auth.getToken();if(t&&String(t).length>20)return String(t).replace(/^Bot\s+/i,"").trim();}}catch(_e){}
  try{var m=fbp("getToken");if(m&&m.getToken){var t2=m.getToken();if(t2)return String(t2).replace(/^Bot\s+/i,"").trim();}}catch(_e2){}
  return "";
}
function meId(){
  try{if(M.UserStore&&M.UserStore.getCurrentUser){var u=M.UserStore.getCurrentUser();if(u&&u.id)return String(u.id);}}catch(_e){}
  return "";
}
function sleep(ms){return new Promise(function(r){setTimeout(r,Math.max(0,ms|0));});}

/* Endcord parseEmoji */
function parseEmoji(text){
  var t=String(text||"").trim();
  if(!t)return null;
  var custom=t.match(/^<(a?):(\w+):(\d+)>$/);
  if(custom)return {id:custom[3],name:custom[2],animated:!!custom[1]};
  return {id:null,name:t,animated:false};
}

/* fade encode for REST fallback */
function emojiEncode(emoji){
  var em=String(emoji||"").trim();
  var m=em.match(/^<(a?):(\w+):(\d+)>$/);
  if(m)em=m[2]+":"+m[3];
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
    "X-Debug-Options":"bugReporterEnabled"
  };
}

function rememberDone(key){
  if(doneKeys[key])return;
  doneKeys[key]=1;doneOrder.push(key);
  if(doneOrder.length>4000){var d=doneOrder.splice(0,2000);for(var i=0;i<d.length;i++)delete doneKeys[d[i]];}
}

/** Endcord hooks.react — PRIMARY */
function reactNative(channelId, messageId, emojiObj){
  try{
    if(!M.ReactionActions||typeof M.ReactionActions.addReaction!=="function")return Promise.resolve(null);
    var payload={id:emojiObj.id==null?null:String(emojiObj.id),name:String(emojiObj.name),animated:!!emojiObj.animated};
    var ret=M.ReactionActions.addReaction(String(channelId),String(messageId),payload);
    return Promise.resolve(ret).then(function(){
      return {ok:true,via:"ReactionActions"};
    }).catch(function(err){
      return {ok:false,via:"ReactionActions",error:String(err&&err.message||err)};
    });
  }catch(e){
    return Promise.resolve({ok:false,via:"ReactionActions",error:String(e)});
  }
}

/** Discord HTTP module put */
function reactHTTP(channelId, messageId, emojiStr, burst){
  if(!M.HTTP||typeof M.HTTP.put!=="function")return Promise.resolve(null);
  var em=emojiEncode(emojiStr);
  if(!em)return Promise.resolve({ok:false,error:"bad emoji"});
  var typ=burst?1:0;
  var url="/channels/"+channelId+"/messages/"+messageId+"/reactions/"+em+"/@me?location=Message&type="+typ;
  try{
    var p=M.HTTP.put({url:url,body:undefined,oldFormErrors:true});
    return Promise.resolve(p).then(function(){return {ok:true,via:"HTTP"};}).catch(function(err){
      var st=err&&(err.status||err.statusCode)||0;
      return {ok:false,via:"HTTP",status:st,error:String(err&&err.message||err)};
    });
  }catch(e){return Promise.resolve({ok:false,via:"HTTP",error:String(e)});}
}

/** fade raw PUT fallback */
function reactFetch(channelId, messageId, emojiStr, burst){
  var token=getToken();
  if(!token)return Promise.resolve({ok:false,error:"no token"});
  var em=emojiEncode(emojiStr);
  if(!em)return Promise.resolve({ok:false,error:"bad emoji"});
  if(burst&&burstDisabled)burst=false;
  var typ=burst?1:0;
  var base=API+"/channels/"+channelId+"/messages/"+messageId+"/reactions/"+em+"/@me";
  var urls=[base+"?location=Message&type="+typ, base+"?type="+typ, base];
  var h=reactHeaders();
  h.Authorization=token;

  function one(i){
    if(i>=urls.length)return Promise.resolve({ok:false,error:"all urls failed"});
    var url=urls[i];
    if(typeof fetch!=="function")return Promise.resolve({ok:false,error:"no fetch"});
    return fetch(url,{method:"PUT",headers:h,body:""}).then(function(r){
      return r.text().then(function(txt){
        if(r.status===200||r.status===201||r.status===204)return {ok:true,via:"fetch"};
        if(r.status===429){
          var ra=1.5;try{var d=JSON.parse(txt);ra=parseFloat(d.retry_after)||1.5;}catch(_e){}
          return {ok:false,retry:Math.max(0.35,Math.min(ra,60))};
        }
        if(r.status===400||r.status===404)return one(i+1);
        if((r.status===401||r.status===403)&&burst)burstDisabled=true;
        return {ok:false,status:r.status,error:txt.slice(0,80),via:"fetch"};
      });
    }).catch(function(e){return {ok:false,error:String(e)};});
  }
  return one(0);
}

async function reactOnce(channelId, messageId, emojiStr){
  var key=String(channelId)+"|"+String(messageId)+"|"+String(emojiStr);
  if(doneKeys[key]){stats.skip++;return true;}
  var unlock=channelRL[channelId]||0;
  var now=Date.now()/1000;
  if(unlock>now)await sleep((unlock-now)*1000);

  var emojiObj=parseEmoji(emojiStr);
  if(!emojiObj){stats.fail++;lastError="bad emoji";return false;}

  /* 1) native ReactionActions — same as Endcord AutoReact */
  var r1=await reactNative(channelId,messageId,emojiObj);
  if(r1&&r1.ok){
    rememberDone(key);stats.reacts++;lastOk="ReactionActions";lastError="";
    log("ok via ReactionActions",emojiStr);
    return true;
  }
  if(r1&&r1.error)log("ReactionActions fail",r1.error);

  /* 2) HTTP module */
  var mode=storage.mode==="super"?"super":"regular";
  var burst=mode==="super"&&!burstDisabled;
  var r2=await reactHTTP(channelId,messageId,emojiStr,burst);
  if(r2&&r2.ok){
    rememberDone(key);stats.reacts++;lastOk="HTTP";lastError="";
    log("ok via HTTP");
    return true;
  }

  /* 3) fetch PUT fade shape */
  for(var t=0;t<3;t++){
    var r3=await reactFetch(channelId,messageId,emojiStr,burst);
    if(r3&&r3.ok){
      rememberDone(key);stats.reacts++;lastOk="fetch";lastError="";
      log("ok via fetch");
      return true;
    }
    if(r3&&r3.retry>0){
      channelRL[channelId]=(Date.now()/1000)+r3.retry;
      await sleep(r3.retry*1000);
      continue;
    }
    if(burst){burst=false;continue;}
    if(r3&&r3.error)lastError=r3.error;
    break;
  }

  stats.fail++;
  rememberDone(key);
  if(!lastError)lastError=(r1&&r1.error)||(r2&&r2.error)||"react failed";
  log("fail",lastError);
  return false;
}

function onMessageCreate(payload){
  try{
    ensure();
    if(!storage.enabled)return;
    /* exact Endcord shape */
    if(!payload||typeof payload!=="object")return;
    if(payload.optimistic)return;
    var message=payload.message;
    if(!message||typeof message!=="object")return;
    if(!message.id||!message.channel_id)return;
    stats.seen++;

    var authorId=message.author&&message.author.id?String(message.author.id):"";
    if(!authorId)return;

    var me=meId();
    if(!me){resolveMods();me=meId();}
    if(!me){lastError="no me id";return;}
    if(authorId!==me)return; /* YOUR messages only */
    stats.self++;

    var emoji=String(storage.emoji||"").trim();
    if(!emoji)return;

    var delay=Number(storage.delayMs);if(!isFinite(delay)||delay<0)delay=80;
    var ch=String(message.channel_id);
    var mid=String(message.id);
    log("self message",mid,"in",ch,"→",emoji);
    setTimeout(function(){
      reactOnce(ch,mid,emoji).then(function(ok){
        if(ok)log("reacted",mid);
        else log("missed",mid,lastError);
      }).catch(function(e){log("react err",String(e));});
    },delay);
  }catch(e){log("onMessageCreate",String(e));}
}

function subscribe(){
  if(subscribed)return true;
  resolveMods();
  var D=M.Dispatcher;
  if(!D||typeof D.subscribe!=="function"){
    log("no FluxDispatcher");
    lastError="no FluxDispatcher";
    return false;
  }
  try{
    var u=D.subscribe("MESSAGE_CREATE",onMessageCreate);
    if(typeof u==="function")keep(u);
    else keep(function(){try{D.unsubscribe("MESSAGE_CREATE",onMessageCreate);}catch(_e){}});
    subscribed=true;
    lastError="";
    log("subscribed MESSAGE_CREATE");
    return true;
  }catch(e){
    lastError="subscribe "+String(e);
    log(lastError);
    return false;
  }
}

function onLoad(){
  try{
    ensure();resolveMods();
    delayDraft=null;emojiDraft=null;modeDraft=null;
    if(!subscribe()){
      setTimeout(function(){if(!subscribe())setTimeout(subscribe,2000);},500);
    }
    log("onLoad 2.2.1 RA="+!!(M.ReactionActions&&M.ReactionActions.addReaction));
    toast("Autoreact 2.2.1.1 · "+(storage.enabled?"on":"off")+" · "+storage.emoji);
  }catch(e){log("onLoad",String(e));}
}
function onUnload(){
  for(var i=0;i<unsubs.length;i++){try{unsubs[i]();}catch(_e){}}
  unsubs.length=0;subscribed=false;
  log("onUnload reacts="+stats.reacts);
}

function statusLine(){
  return (storage.enabled?"ON":"OFF")
    +" · "+storage.emoji
    +" · "+(subscribed?"listening":"NOT listening")
    +" · seen "+stats.seen+" self "+stats.self+" ok "+stats.reacts+" fail "+stats.fail
    +(lastOk?" · via "+lastOk:"")
    +(lastError?" · "+lastError:"");
}

function Settings(){
  resolveMods();
  try{if(vendetta.storage&&vendetta.storage.useProxy)vendetta.storage.useProxy(storage);}catch(_e){}
  ensure();
  if(!subscribed)subscribe();
  var React=M.React,RN=M.RN,Forms=M.Forms;
  if(!React||!React.createElement)return null;
  var status=statusLine();

  if(Forms&&Forms.FormRow){
    try{
      var kids=[];
      kids.push(React.createElement(Forms.FormRow,{label:"Autoreact 2.2.1",subLabel:status}));
      if(Forms.FormDivider)kids.push(React.createElement(Forms.FormDivider,null));
      if(Forms.FormSwitch){
        kids.push(React.createElement(Forms.FormRow,{
          label:"Enabled — your messages only",
          subLabel:subscribed?"MESSAGE_CREATE hooked":"tap Resubscribe",
          trailing:React.createElement(Forms.FormSwitch,{
            value:!!storage.enabled,
            onValueChange:function(v){try{storage.enabled=!!v;}catch(_e){}toast(v?"on":"off");}
          })
        }));
      }
      if(Forms.FormInput){
        kids.push(React.createElement(Forms.FormInput,{
          title:"Emoji (👍 or <:name:id>)",
          value:emojiDraft!=null?emojiDraft:String(storage.emoji||""),
          placeholder:"👍",
          onChange:function(v){emojiDraft=String(v==null?"":v);try{var t=emojiDraft;if(t.trim())storage.emoji=t.trim();}catch(_e){}}
        }));
        kids.push(React.createElement(Forms.FormInput,{
          title:"Mode (regular / super)",
          value:String(storage.mode||"regular"),
          onChange:function(v){modeDraft=String(v==null?"":v);var m=modeDraft.toLowerCase().trim();try{if(m==="super"||m==="burst")storage.mode="super";else if(m==="regular"||m==="normal")storage.mode="regular";}catch(_e){}}
        }));
        kids.push(React.createElement(Forms.FormInput,{
          title:"Delay ms (0 = instant)",
          value:delayDraft!=null?delayDraft:String(storage.delayMs!=null?storage.delayMs:80),
          placeholder:"80",
          onChange:function(v){
            /* keep draft so mid-typing is not forced back to default */
            delayDraft=String(v==null?"":v);
            var s=delayDraft.replace(/[^\d]/g,"");
            if(s==="")return; /* empty while typing — do not write 80 */
            var n=parseInt(s,10);
            if(isFinite(n)&&n>=0)try{storage.delayMs=Math.min(n,120000);}catch(_e){}
          }
        }));
      }
      if(Forms.FormDivider)kids.push(React.createElement(Forms.FormDivider,null));
      kids.push(React.createElement(Forms.FormRow,{label:"Resubscribe + resolve modules",onPress:function(){
        subscribed=false;resolveMods();
        var ok=subscribe();
        toast(ok?"listening · RA="+!!(M.ReactionActions&&M.ReactionActions.addReaction):"no dispatcher");
      }}));
      kids.push(React.createElement(Forms.FormRow,{label:"Quick 👍",onPress:function(){storage.emoji="👍";storage.mode="regular";toast("👍");}}));
      kids.push(React.createElement(Forms.FormRow,{label:"Quick ❤️",onPress:function(){storage.emoji="❤️";storage.mode="regular";toast("❤️");}}));
      kids.push(React.createElement(Forms.FormRow,{label:"Status",subLabel:status}));
      if(Forms.FormSection)return React.createElement(Forms.FormSection,{title:"Autoreact 2.2.1"},kids);
      return React.createElement(React.Fragment||"div",null,kids);
    }catch(e){log("Forms",String(e));}
  }

  if(RN&&(RN.ScrollView||RN.View)&&RN.Text){
    try{
      var Scroll=RN.ScrollView||RN.View;
      var Touch=RN.TouchableOpacity||RN.Pressable||RN.View;
      var TI=RN.TextInput;
      var rows=[];
      rows.push(React.createElement(RN.Text,{key:"h",style:{color:"#fff",fontSize:18,fontWeight:"700",margin:16}},"Autoreact 2.2.1"));
      rows.push(React.createElement(RN.Text,{key:"s",style:{color:"#888",marginHorizontal:16,marginBottom:12}},status));
      function field(key,label,ph,fn){
        rows.push(React.createElement(RN.Text,{key:key+"l",style:{color:"#bbb",marginHorizontal:16,marginTop:8}},label));
        if(TI)rows.push(React.createElement(TI,{key:key+"i",value:(key==="delayMs"&&delayDraft!=null)?delayDraft:String(storage[key]==null?"":storage[key]),placeholder:ph,placeholderTextColor:"#666",onChangeText:fn,style:{color:"#fff",backgroundColor:"#1e1f22",marginHorizontal:16,borderRadius:8,padding:12,marginTop:4}}));
      }
      field("emoji","Emoji","👍",function(t){storage.emoji=String(t||"").trim()||"👍";});
      field("mode","Mode","regular",function(t){var m=String(t||"").toLowerCase();storage.mode=(m==="super")?"super":"regular";});
      field("delayMs","Delay ms","80",function(t){delayDraft=String(t==null?"":t);var s=delayDraft.replace(/[^\d]/g,"");if(s==="")return;var n=parseInt(s,10);if(isFinite(n)&&n>=0)storage.delayMs=Math.min(n,120000);});
      rows.push(React.createElement(Touch,{key:"en",onPress:function(){storage.enabled=!storage.enabled;toast(storage.enabled?"on":"off");},style:{padding:14,backgroundColor:storage.enabled?"#3BA55D":"#4e5058",marginHorizontal:16,borderRadius:8,marginTop:16}},
        React.createElement(RN.Text,{style:{color:"#fff",textAlign:"center",fontWeight:"700"}},storage.enabled?"Enabled":"Disabled")));
      rows.push(React.createElement(Touch,{key:"sub",onPress:function(){subscribed=false;resolveMods();toast(subscribe()?"listening":"no dispatcher");},style:{padding:14,backgroundColor:"#5865F2",marginHorizontal:16,borderRadius:8,marginTop:8}},
        React.createElement(RN.Text,{style:{color:"#fff",textAlign:"center",fontWeight:"700"}},"Resubscribe")));
      return React.createElement(Scroll,{style:{flex:1}},rows);
    }catch(e){log("RN",String(e));}
  }
  return null;
}

return{onLoad:onLoad,onUnload:onUnload,settings:Settings};
})()
