const ChatUI=(()=>{
  const cloud=CloudVillage;
  function markup(label){
    return '<section class="chat-view"><div class="chat-feed" role="log" aria-label="'+UI.escape(label)+'" aria-live="polite" tabindex="0">'+
      '<p>Loading messages…</p></div><form class="chat-form" id="chat-compose"><label for="chat-message">Message</label><div class="chat-compose">'+
      '<textarea id="chat-message" rows="2" name="message" required maxlength="'+chatMessageLimit+'"></textarea>'+
      '<button type="submit" class="ui-button primary">Send</button></div></form>'+
      '<p class="chat-status" role="status" hidden></p><p class="chat-send-error" role="status" hidden></p></section>';
  }
  function mount(root,endpoint,{onRead,backToChat}={}){
    const view=root.querySelector('.chat-view');
    const feed=view.querySelector('.chat-feed'),form=view.querySelector('form');
    const input=form.querySelector('textarea'),send=form.querySelector('button');
    const status=view.querySelector('.chat-status'),sendError=view.querySelector('.chat-send-error');
    const playerId=cloud.link?.player.id;
    const current=()=>view.isConnected&&UI.isModalOpen()&&cloud.verified&&cloud.link?.player.id===playerId;
    const atBottom=()=>feed.scrollHeight-feed.clientHeight-feed.scrollTop<16;
    const notice=(node,message)=>{node.textContent=message;node.hidden=!message;};
    let cursor=0,timer,inFlight=false,first=true,retry;
    let lastIncoming=0,readThrough=0,marking=false;

    async function markRead(){
      if(!current()||document.hidden||marking||lastIncoming<=readThrough||!atBottom())return;
      const messageId=lastIncoming;
      marking=true;
      try{
        await cloud.api(endpoint+'/read','POST',{messageId});
        readThrough=messageId;
        void onRead?.();
      }catch{
        // A later refresh can retry the read position without interrupting the chat.
      }finally{marking=false;}
    }
    if(onRead)feed.addEventListener('scroll',markRead,{passive:true});

    function appendMessages(messages){
      const bottom=first||atBottom();
      if(first){feed.replaceChildren();first=false;}
      if(messages.length){
        feed.querySelector('.chat-empty')?.remove();
        feed.insertAdjacentHTML('beforeend',messages.map(message=>{
          const own=message.senderId===playerId,time=new Date(message.createdAt);
          if(onRead&&!own)lastIncoming=message.id;
          return '<article class="chat-message'+(own?' chat-message-own':'')+'"><header><strong>@'+UI.escape(message.username)+
            '</strong><time datetime="'+time.toISOString()+'">'+UI.escape(time.toLocaleString([], {month:'short',day:'numeric',hour:'numeric',minute:'2-digit'}))+
            '</time></header>'+(message.replay&&backToChat?
              '<div class="chat-replay">'+icon('map',34)+'<div><small>Battle replay</small><strong>'+UI.escape(message.body)+
              '</strong></div><button type="button" class="ui-button primary" data-watch="'+message.id+
              '"><span class="activity-play" aria-hidden="true"></span>Play</button></div>':
              '<p>'+UI.escape(message.body)+'</p>')+'</article>';
        }).join(''));
        cursor=messages.at(-1).id;
        while(feed.childElementCount>120)feed.firstElementChild.remove();
      }else if(!feed.childElementCount){
        feed.innerHTML='<p class="chat-empty">No messages yet.</p>';
      }
      if(bottom)feed.scrollTop=feed.scrollHeight;
      if(onRead)void markRead();
    }

    if(backToChat)feed.onclick=async event=>{
      const play=event.target.closest('[data-watch]');
      if(!play||play.disabled||!current())return;
      play.disabled=true;
      notice(sendError,'');
      try{
        const {site,mission,orders}=await cloud.api(endpoint+'/replay?messageId='+encodeURIComponent(play.dataset.watch));
        if(current()&&!BattleView.replay(site,mission,orders,{back:backToChat,backLabel:'Back to chat'}))
          notice(sendError,'This replay is unavailable.');
      }catch(error){if(current())notice(sendError,error.message);}
      finally{play.disabled=false;}
    };

    async function refresh(){
      clearTimeout(timer);
      if(!current()||inFlight||form.hidden)return;
      inFlight=true;
      try{
        if(document.hidden)return;
        const {messages}=await cloud.api(endpoint+(cursor?'?after='+cursor:''));
        if(!current())return;
        notice(status,'');
        appendMessages(messages);
      }catch(error){
        if(!current())return;
        notice(status,error.message);
        if(error.status===403){
          feed.replaceChildren();
          form.hidden=true;
        }
      }finally{
        inFlight=false;
        if(current()&&!form.hidden)timer=setTimeout(refresh,4500);
      }
    }

    form.onsubmit=async event=>{
      event.preventDefault();
      if(!current()||send.disabled||form.hidden)return;
      const message=input.value.trim();
      if(!message){notice(sendError,'Enter a message first.');return;}
      if(retry?.message!==message)retry={message,requestId:crypto.randomUUID()};
      send.disabled=true;
      notice(sendError,'');
      try{
        await cloud.api(endpoint,'POST',retry);
        retry=null;
        if(!current())return;
        if(input.value.trim()===message)input.value='';
        feed.scrollTop=feed.scrollHeight;
        void refresh();
      }catch(error){
        if(current()){
          notice(sendError,error.message);
          if(error.status===403)void refresh();
        }
      }finally{send.disabled=false;}
    };
    void refresh();
  }
  return {markup,mount};
})();
