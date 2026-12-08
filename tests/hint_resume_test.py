from playwright.sync_api import sync_playwright
import os
url='file://'+os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'index.html'); errs=[]; fails=[]
def check(n,c,i=''):
    print(('PASS ' if c else 'FAIL ')+n, i)
    if not c: fails.append(n)
with sync_playwright() as p:
    b=p.chromium.launch(); ctx=b.new_context(viewport={'width':1280,'height':900}); pg=ctx.new_page()
    pg.on('pageerror', lambda e: errs.append(str(e))); pg.route('**/pretendard*', lambda r: r.abort())
    # --- 이어서 풀기
    pg.goto(url); pg.wait_for_timeout(150)
    check('1 시험 전: 이어서 풀기 숨김, 큰 버튼 고정', (not pg.is_visible('#h-resume')) and pg.inner_text('#h-exam')=='60분 시험 보기')
    pg.click('#h-exam'); pg.click('#e-body .chip >> nth=0'); pg.click('text=60분 시험 시작'); pg.keyboard.press('1'); pg.keyboard.press('ArrowRight'); pg.keyboard.press('ArrowRight')
    pg.click('a.brand'); pg.wait_for_timeout(100)
    check('2a 시험 중: 제목 오른쪽에 이어서 풀기 표시', pg.is_visible('#h-resume') and pg.inner_text('#h-resume')=='이어서 풀기' and pg.inner_text('#h-exam')=='60분 시험 보기')
    hb=pg.locator('#h-resume').bounding_box(); tb=pg.locator('.mode >> nth=1').locator('h2').bounding_box(); cb=pg.locator('.mode >> nth=1').bounding_box()
    pg.screenshot(path='/tmp/h1.png', clip={'x':160,'y':60,'width':960,'height':520})
    pg.click('#h-resume'); pg.wait_for_timeout(100)
    check('2c 누르면 풀던 문제로', pg.evaluate('E.idx')==2 and pg.is_visible('#e-time'))
    pg.reload(); pg.goto(url+'#home'); pg.wait_for_timeout(100); check('2d 새로고침 뒤에도 표시', pg.is_visible('#h-resume'))
    pg.goto(url+'#exam'); pg.click('.e-bar >> text=제출'); pg.click('text=제출하고 채점'); pg.click('a.brand'); pg.wait_for_timeout(100)
    check('3 제출 후: 다시 숨김', not pg.is_visible('#h-resume'))
    pg.goto(url+'#exam'); pg.click('text=다음 회차 보기'); pg.click('text=60분 시험 시작'); pg.evaluate('E.endAt = Date.now() - 1000; eSave()'); pg.reload(); pg.goto(url+'#home'); pg.wait_for_timeout(100)
    check('3b 시간이 끝난 시험: 숨김', not pg.is_visible('#h-resume'))
    # --- 힌트
    def to_type(t):
        pg.goto(url+'#practice'); pg.wait_for_timeout(80); pg.click({'mc':'#p-type .chip:nth-child(2)','ox':'#p-type .chip:nth-child(3)','sa':'#p-type .chip:nth-child(4)'}[t]); pg.wait_for_timeout(500)
    for t in ['mc','ox','sa']:
        to_type(t)
        check(t+' 처음: 힌트 보기 버튼만', pg.inner_text('#p-hint-btn')=='힌트 보기' and pg.locator('#p-hint .q-ctx').count()==0)
        if t=='sa': pg.click('#sa-input'); pg.keyboard.type('abc')
        pg.click('#p-hint-btn'); h1=pg.inner_text('#p-hint .q-ctx >> nth=0')
        check(t+' 1단계', '파트 문제입니다' in h1 and pg.inner_text('#p-hint-btn')=='힌트 더 보기', h1[:40])
        pg.click('#p-hint-btn'); h2=pg.inner_text('#p-hint .q-ctx >> nth=1')
        ans=pg.evaluate('P.cur.type==="sa" ? P.cur.ansText : String(P.cur.ans+1)')
        ok2 = (('번은 정답이 아닙니다' in h2 and not h2.replace('힌트 2','').strip().startswith(ans)) if t=='mc' and pg.evaluate('P.cur.opts.length')>=3 else (ans.replace(' ','') not in h2 if t=='sa' else len(h2)>10))
        check(t+' 2단계, 버튼 사라짐', ok2 and pg.locator('#p-hint-btn').count()==0, h2[:60])
        if t=='sa':
            check('sa 입력값·포커스 유지', pg.input_value('#sa-input')=='abc' and pg.evaluate('document.activeElement.id')=='sa-input')
            pg.keyboard.type('d'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
            check('sa 힌트 뒤 Enter 제출 정상', pg.evaluate('P.done') and pg.evaluate('P.val')=='abcd' and pg.locator('#p-body .fb').count()==1)
        else: pg.keyboard.press('1'); pg.wait_for_timeout(80)
        check(t+' 답한 뒤: 힌트 2개 유지, 버튼 없음', pg.locator('#p-hint .q-ctx').count()==2 and pg.locator('#p-hint-btn').count()==0)
        if t=='mc': pg.screenshot(path='/tmp/h2.png')
        pg.wait_for_timeout(480); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
        check(t+' 다음 문제: 힌트 초기화', pg.evaluate('P.hints.length')==0 and pg.locator('#p-hint .q-ctx').count()==0 and pg.inner_text('#p-hint-btn')=='힌트 보기')
    to_type('sa'); pg.fill('#sa-input','x'); pg.keyboard.press('Enter'); pg.wait_for_timeout(100)
    check('힌트 안 쓰고 답함: 힌트 영역 숨김', not pg.is_visible('#p-hint'))
    st=pg.evaluate('JSON.stringify([weak, notes.length])')
    # 모의고사·오답 다시 풀기에는 없음
    pg.goto(url+'#exam'); pg.wait_for_timeout(100)
    if pg.locator('text=다음 회차 보기').count(): pg.click('text=다음 회차 보기')
    pg.click('text=60분 시험 시작'); check('모의고사: 힌트 버튼 없음', pg.locator('#v-exam >> text=힌트').count()==0)
    pg.goto(url+'#notes'); pg.wait_for_timeout(100); pg.click('text=오답 다시 풀기'); pg.wait_for_timeout(100)
    check('오답 다시 풀기: 힌트 버튼 없음', pg.locator('#v-notes >> text=힌트').count()==0 and pg.locator('#n-body .q').count()==1)
    b.close()
print('PAGE ERRORS', errs); print('FAILED', fails)
