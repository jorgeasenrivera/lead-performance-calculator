import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
const { chromium, webkit } = await import(process.env.FEEL_PLAYWRIGHT || "playwright");
const engine = process.env.FEEL_BROWSER === "webkit" ? webkit : chromium;
const url = process.env.FEEL_URL || "http://127.0.0.1:5628";
assert.match(url, /^http:\/\/127\.0\.0\.1:\d+\/?$/);
const evidence = process.env.PROBE_EVIDENCE_DIR || "/tmp/sage-departure";
await mkdir(evidence, { recursive: true });
const [{ person_id: id }] = await (await fetch("http://127.0.0.1:5433/rest/v1/floor_people")).json();
assert.ok(id);
const b = await engine.launch(engine === webkit ? {} : {
  ...(process.env.FEEL_CHROME ? { executablePath: process.env.FEEL_CHROME } : {}),
  args: ["--no-sandbox", "--no-proxy-server"],
});
try {
  for (const [width, roomName, forDay, fail, dual] of [[320,"Live Floor",false,false],[390,"Phone Line",true,false],[390,"Live Floor",true,false],[390,"Phone Line",false,true],[390,"Live Floor",true,"exit"],[390,"Live Floor",true,false,"both"],[390,"Phone Line",true,false,"retry"]]) {
    if (process.env.PROBE_DUAL_ONLY === "1" && !dual) continue;
    const floor = roomName === "Live Floor";
    const table = floor ? "floor_public" : "queue_public";
    const checkout = floor && forDay;
    let refuseFloor = dual === "retry";
    const c = await b.newContext({ viewport:{width,height:844},isMobile:true,hasTouch:true,serviceWorkers:"block",timezoneId:"America/New_York",reducedMotion:(!floor && !fail)||(checkout&&!fail)?"no-preference":"reduce" });
    const p = await c.newPage(), writes = [], errors = [];
    p.on("pageerror",e=>errors.push(e.message));
    const fakeRow = new Map();
    await c.route(/\/rest\/v1\/(floor_public|queue_public)\?/, async route=>{
      const req=route.request(), name=new URL(req.url()).pathname.split("/").at(-1);
      if(req.method()==="PATCH"){
        const payload=req.postDataJSON();
        writes.push({name,data:payload.data});
        if(checkout) await new Promise(resolve=>setTimeout(resolve,300));
        if((name==="floor_public" && refuseFloor) || fail===true || fail==="exit"&& !payload.data.line.some(x=>x.id===id)) return route.fulfill({json:{message:"Fixture rejected"},status:500});
        const prev=fakeRow.get(req.url().split("?")[0]);
        assert.ok(prev);
        fakeRow.set(req.url().split("?")[0],{...prev,...payload});
        return route.fulfill({json:[{id:prev.id}]});
      }
      assert.equal(req.method(),"GET");
      const res=await route.fetch(), body=await res.json(), key=req.url().split("?")[0];
      const patch=x=>{
        if(!x?.data?.line) return x;
        if(fakeRow.has(key)) return fakeRow.get(key);
        const self=x.data.line.find(y=>y.id===id)||x.data.line[0];
        const line=[{id:"demo-ahead",label:"Alex Demo",status:"waiting",joinedAt:"2026-12-18T14:00:00Z"},
          ...x.data.line.filter(y=>y.id!==id&&y.id!=="demo-ahead"),
          ...(dual || name === table ? [{...self,id,label:"Dev Okonjo",name:"Dev Okonjo",
            status:"waiting",joinedAt:"2026-12-18T14:01:00Z"}] : [])];
        if (checkout && name==="floor_public") line.unshift(line.pop());
        const next={...x,data:{...x.data,line}};
        fakeRow.set(key,next);
        return next;
      };
      await route.fulfill({response:res,json:Array.isArray(body)?body.map(patch):patch(body)});
    });
    p.setDefaultTimeout(16000);
    await p.clock.setFixedTime(new Date("2026-12-18T16:00:00Z"));
    await p.addInitScript(()=>{
      localStorage.setItem("lpc:last-view","sage-demo");
      localStorage.setItem("lpcf:pref:mile","0");
    });
    await p.goto(url);
    await p.locator('input[type=email],input[autocomplete=username]').fill("demo@sageonline.app");
    await p.locator('input[type=password]').fill("x");
    await p.getByRole("button",{name:"Sign in",exact:true}).click();
    await p.addLocatorHandler(p.getByRole("button",{name:"Close the round-up",exact:true}),x=>x.click());
    await p.addLocatorHandler(p.getByRole("button",{name:"Back to work",exact:true}),x=>x.click());
    await p.getByRole("tab",{name:roomName}).click();
    const scope=p.locator(floor?".sf-pane-floor:not([inert])":".ar-room[data-room=line]:not([inert])");
    if(!floor) await scope.getByRole("button",{name:"Leave the desk"}).waitFor();
    const grab=p.getByRole("button",{name:"Grab the next up",exact:true});
    if(checkout) await grab.waitFor();
    const trigger=scope.getByRole("button",{name:floor?"Leave the floor":"Leave the line",exact:true});
    await trigger.click();
    const d=p.getByRole("dialog",{name:`Leave ${roomName}?`});
    const back=d.getByRole("button",{name:"Go back"});
    const now=d.getByRole("button",{name:"Leave for now"});
    const day=d.getByRole("button",{name:dual?"For the day":"Leave for the day",exact:true});
    await d.waitFor();
    await p.waitForFunction(()=>document.activeElement?.classList.contains("sales-room-confirm-back"));
    const bounds=await d.boundingBox(), choices=await Promise.all([now.boundingBox(),day.boundingBox()]);
    assert.ok(bounds.x>=0 && bounds.x+bounds.width<=width+1 && Math.abs(bounds.y+bounds.height/2-422)<3);
    assert.ok(choices[0].x<choices[1].x && Math.abs(choices[0].y-choices[1].y)<2);
    await back.press("Tab"); assert.equal(await now.evaluate(el=>el===document.activeElement),true);
    await now.press("Shift+Tab"); assert.equal(await back.evaluate(el=>el===document.activeElement),true);
    await p.screenshot({path:`${evidence}/${floor?"floor":"phone"}-${width}-choices.png`});
    const before=writes.length;
    await back.click();await d.waitFor({state:"hidden"});
    assert.equal(writes.length,before);
    await trigger.press("Enter");
    await back.waitFor();
    await back.press("Escape");
    await d.waitFor({state:"hidden"});
    assert.equal(writes.length,before);
    await trigger.press("Enter");
    await d.waitFor();
    await (forDay?day:now).click();
    if (dual) {
      const both=d.getByRole("button",{name:"Leave both lines for the day",exact:true});
      await both.waitFor();
      assert.equal(writes.length,before,"scope is a separate confirmation");
      await p.screenshot({path:`${evidence}/both-${floor?"floor":"phone"}-scope.png`});
      await both.click();
      const done=p.getByText("Left for the day",{exact:true});
      if (dual === "retry") {
        await d.getByText(/You’ve left Phone Line. Live Floor isn’t confirmed/).waitFor();
        assert.equal(await done.count(),0);
        refuseFloor=false;
        await d.getByRole("button",{name:"Check again",exact:true}).click();
      }
      await done.waitFor().catch(async error => {
        console.error({dialog:await d.textContent({timeout:1000}).catch(() => null), writes:writes.slice(before).map(x=>x.name), errors});
        throw error;
      });
      assert.deepEqual(writes.slice(before).map(x=>x.name),
        dual === "retry" ? ["queue_public","floor_public","floor_public"] : ["queue_public","floor_public"]);
      assert.equal(writes.at(-1).data.checkouts.filter(x=>x.id===id).length,1);
      assert.ok(!writes.at(-1).data.line.some(x=>x.id===id));
      assert.ok(!Object.values(writes[before].data.stations||{}).some(x=>x.id===id));
      assert.deepEqual(errors,[]);
      console.log(engine.name(),width,roomName,{dual},"PASS");
      await c.unrouteAll({behavior:"wait"});
      await c.close();
      continue;
    }
    if (checkout) {
      await p.getByRole("status").filter({hasText:"Leaving Live Floor…"}).waitFor();
      assert.equal(await p.locator(".sf-pane-floor .sf-uptake, .next-up-takeover").count(),0,"checkout owns the screen");
      assert.equal(await grab.count(),0,"checkout removes the next-up action");
      assert.equal(await p.locator(".sf-pane-floor").getAttribute("inert"),"");
      assert.equal(await p.getByRole("dialog",{name:"End-of-day checkout"}).count(),0,"no receipt step in the approved flow");
      assert.equal(await p.getByRole("button",{name:"Good night"}).count(),0);
      await p.getByRole("status").filter({hasText:"Leaving Live Floor…"}).waitFor({state:"hidden"});
      assert.equal(await p.getByRole("dialog",{name:"End-of-day checkout"}).count(),0);
    }
    if(fail){
      await p.getByText(/Couldn’t confirm you left/).waitFor();
      await trigger.waitFor();
      assert.equal(await p.getByText(floor?"Left for the day":"You’ve left the line",{exact:true}).count(),0);
      if(fail==="exit"){
        const persisted=Array.from(fakeRow.entries()).find(([k])=>k.endsWith("/floor_public"))?.[1]?.data;
        assert.equal(writes.length-before,1,"manual checkout and departure use one write");
        assert.equal((persisted.checkouts||[]).filter(x=>x.id===id).length,0,"failed departure does not file a checkout");
        assert.equal(persisted.line[0]?.id,id,"position remains on the server");
        await grab.waitFor();
      }
    } else {
      const done=p.getByText(forDay?"Left for the day":floor?"You’ve left the floor":"You’ve left the line",{exact:true});
      await done.waitFor();
      const cue=p.locator(".sales-floor-exit-cue");
      const duration=(floor ? (forDay ? 2380 : 1770) : (forDay ? 1880 : 1460))+"ms";
      assert.equal(await cue.evaluate(el=>el.style.getPropertyValue("--exit-time")),duration);
      if(floor && !checkout) {
        assert.equal(await cue.getAttribute("data-reduced"),"true");
        assert.equal(await cue.locator(".sales-floor-exit-art").evaluate(e=>getComputedStyle(e).display),"none");
      }
      if(floor && checkout) {
        assert.equal(await cue.locator(".sales-floor-exit-leaf").evaluate(e=>getComputedStyle(e).animationName),"sales-floor-exit-leaf");
        await p.waitForFunction(()=>parseFloat(getComputedStyle(document.querySelector(".sales-floor-exit-receipt")).opacity)>.9);
        await p.screenshot({path:`${evidence}/floor-${width}-done.png`});
      } else if(!floor) {
        await p.waitForFunction(()=> {
          const turn=document.querySelector(".sales-phone-exit-turn");
          return turn && new DOMMatrixReadOnly(getComputedStyle(turn).transform).m22<-.99;
        });
      }
      assert.equal(writes.length-before,1);
      if(checkout) assert.ok(writes.at(-1).data.checkouts.some(x=>x.id===id),"confirmed Floor departure writes the tracker ticket");
      assert.equal(writes.at(-1).name,table);
      assert.ok(!writes.at(-1).data.line.some(x=>x.id===id));
      assert.ok(writes.at(-1).data.line.some(x=>x.id==="demo-ahead"));
      assert.ok(!Object.values(writes.at(-1).data.stations||{}).some(x=>x.id===id));
      await trigger.waitFor({state:"hidden"});
    }
    assert.deepEqual(errors,[]);
    console.log(engine.name(),width,roomName,{forDay,fail},"PASS");
    await c.unrouteAll({behavior:"wait"});
    await c.close();
  }
}finally{await b.close();}
