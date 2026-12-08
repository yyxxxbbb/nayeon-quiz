from playwright.sync_api import sync_playwright
import os
url='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); errs=[]; fails=[]
def check(name, cond, info=''):
    print(('PASS ' if cond else 'FAIL ')+name, info); 
    if not cond: fails.append(name)
KD='''(o)=>{const i=document.querySelector("#sa-input"); i.dispatchEvent(new KeyboardEvent("keydown",Object.assign({key:"Enter",code:"Enter",bubbles:true,cancelable:true},o)));}'''
CE='''(t)=>{const i=document.querySelector("#sa-input"); i.dispatchEvent(new CompositionEvent(t,{bubbles:true}));}'''
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/pretendard*', lambda r: r.abort())
    cdp=ctx.new_cdp_session(pg)
    st=lambda: pg.evaluate('({done:P.done,n:P.n,key:P.cur.key,fb:!!document.querySelector("#p-body .fb"),act:document.activeElement.id})')
    def fresh():
        pg.goto(url+'#practice'); pg.reload(); pg.click('#p-type .chip:nth-child(4)'); pg.wait_for_timeout(600)
    # A. 실제 조합 상태(CDP)에서 Enter
    fresh(); k=st()['key']; pg.click('#sa-input'); cdp.send('Input.imeSetComposition',{'text':'쇼루밍','selectionStart':3,'selectionEnd':3}); pg.keyboard.press('Enter'); pg.wait_for_timeout(500); s=st()
    check('A 조합 중 Enter → 한 번 채점, 같은 문제에 해설 표시', s['done'] and s['n']==1 and s['key']==k and s['fb'], s)
    # B. 채점 직후 중복 Enter는 무시, 잠금이 풀린 뒤 Enter는 다음 문제
    fresh(); k=st()['key']; pg.fill('#sa-input','쇼루밍'); pg.keyboard.press('Enter'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100); s=st()
    check('B1 연속 Enter 두 번 → 다음으로 건너뛰지 않음', s['done'] and s['key']==k and s['fb'], s)
    pg.wait_for_timeout(500); pg.keyboard.press('Enter'); pg.wait_for_timeout(100); s2=st()
    check('B2 잠시 뒤 Enter → 다음 문제', (not s2['done']) and s2['key']!=k and s2['n']==1, s2)
    # C. 크롬 맥 한글 순서: keydown(조합 중) → compositionend → keydown(Enter)
    fresh(); k=st()['key']; pg.fill('#sa-input','옴니채널'); pg.evaluate(CE,'compositionstart'); pg.evaluate(KD,{'keyCode':229,'isComposing':True}); a=st(); pg.evaluate(CE,'compositionend'); pg.evaluate('()=>{const i=document.querySelector("#sa-input"); if(i) i.dispatchEvent(new KeyboardEvent("keydown",{key:"Enter",code:"Enter",bubbles:true,cancelable:true}));}'); pg.keyboard.press('Enter'); pg.wait_for_timeout(150); s=st()
    check('C 크롬식 이중 Enter → 조합 중에는 화면 유지, 끝난 뒤 한 번 채점', (not a['done']) and s['done'] and s['n']==1 and s['key']==k and s['fb'], (a,s))
    # D. 사파리 순서: compositionend → keydown(229, 조합 아님)
    fresh(); k=st()['key']; pg.fill('#sa-input','옴니채널'); pg.evaluate(CE,'compositionstart'); pg.evaluate(CE,'compositionend'); pg.evaluate(KD,{'keyCode':229,'isComposing':False}); pg.wait_for_timeout(100); s=st()
    check('D 사파리식 순서 → 채점됨', s['done'] and s['n']==1 and s['key']==k, s)
    # E. 조합 중 버튼 클릭
    fresh(); k=st()['key']; pg.click('#sa-input'); cdp.send('Input.imeSetComposition',{'text':'델','selectionStart':1,'selectionEnd':1}); pg.click('text=답 제출'); pg.wait_for_timeout(500); s=st()
    check('E 조합 중 답 제출 버튼 → 채점됨', s['done'] and s['n']==1 and s['key']==k, s)
    # F. 빈 답 제출 → 안내
    fresh(); pg.click('text=답 제출'); check('F 빈 답 → 안내 문구', pg.get_attribute('#sa-input','placeholder')=='답을 먼저 입력해 주세요' and not st()['done'])
    # G. 실제 타이핑(영문·숫자) + Enter
    fresh(); pg.click('#sa-input'); pg.keyboard.type('510'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100); check('G 일반 타이핑 Enter → 채점', st()['done'] and st()['n']==1)
    # H. 모의고사 단답형: Enter 한 번에 한 문제만 이동, 답 저장
    pg.goto(url+'#exam'); pg.reload(); pg.click('text=60분 시험 시작'); n=pg.evaluate('E.qs.length'); first=pg.evaluate('E.qs.findIndex(q=>q.type==="sa")'); pg.click(f'#e-nav .nb >> nth={first}'); pg.wait_for_timeout(500)
    pg.fill('#sa-input','쇼루밍'); pg.keyboard.press('Enter'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('H1 모의고사 Enter 두 번 → 한 문제만 이동, 답 저장', pg.evaluate('E.idx')==first+1 and pg.evaluate(f'E.ans[{first}]')=='쇼루밍', (first, pg.evaluate('E.idx')))
    pg.wait_for_timeout(500); cdp2=cdp; pg.click('#sa-input'); cdp.send('Input.imeSetComposition',{'text':'옴니채널','selectionStart':4,'selectionEnd':4}); pg.keyboard.press('Enter'); pg.wait_for_timeout(500)
    check('H2 모의고사 조합 중 Enter → 저장 후 다음', pg.evaluate('E.idx')==first+2 and pg.evaluate(f'E.ans[{first+1}]')=='옴니채널', pg.evaluate(f'[E.idx,E.ans[{first+1}]]'))
    pg.click(f'#e-nav .nb >> nth={n-1}'); pg.wait_for_timeout(500); pg.fill('#sa-input','공동구매'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('H3 마지막 문제 Enter → 그대로, 답 저장', pg.evaluate('E.idx')==n-1 and pg.evaluate(f'E.ans[{n-1}]')=='공동구매')
    pg.click('.e-bar >> text=제출'); pg.click('text=제출하고 채점'); pg.wait_for_timeout(150); check('H4 제출 → 채점 결과', pg.locator('.result .big-n').count()==1, pg.inner_text('.result h2'))
    # I. 오답노트 다시 풀기 단답형
    pg.click('text=회차 오답노트'); pg.wait_for_timeout(150); pg.click('text=오답 다시 풀기'); pg.wait_for_timeout(500)
    for _ in range(60):
        if pg.locator('#n-body #sa-input').count(): break
        pg.keyboard.press('1'); pg.wait_for_selector('#n-next'); pg.wait_for_timeout(480); pg.keyboard.press('Enter'); pg.wait_for_timeout(60)
    i0=pg.evaluate('N.i'); pg.fill('#sa-input','오답'); pg.keyboard.press('Enter'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('I1 다시 풀기 단답형 연속 Enter → 해설 표시, 건너뛰지 않음', pg.evaluate('N.done') and pg.evaluate('N.i')==i0 and pg.locator('#n-body .fb').count()==1)
    pg.wait_for_timeout(500); pg.keyboard.press('Enter'); pg.wait_for_timeout(100); check('I2 잠시 뒤 Enter → 다음', pg.evaluate('N.i')==i0+1 or not pg.evaluate('N.on'))
    b.close()
print('PAGE ERRORS', errs); print('FAILED', fails)
