import re,os,sys,json,subprocess,numpy as np
ROOT=os.path.abspath(os.path.join(os.path.dirname(__file__),'..','..'))
src=open(ROOT+'/engine.js').read()
H=re.search(r"const HEAD = '([^']+)'",src)[1].split();T=re.search(r"const TAIL = '([^']+)'",src)[1].split()
NAMES=[h+t for h in H for t in T]
VAR={'c':'{}、','e':'{}！','k':'{}か！','o':'{}が追う！','g':'{}、ゴールイン！','t':'{}が先頭！','m':'{}も来た！'}
bn=['','いちばん','にばん','さんばん','よんばん','ごばん','ろくばん','ななばん','はちばん','きゅうばん','じゅうばん','じゅういちばん','じゅうにばん']
num=lambda n:(['','じゅう','にじゅう','さんじゅう'][n//10]+['','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'][n%10])
def shin(n):
    s=num(n)+'ばしん'; return s.replace('じゅうばしん','じゅうばしん')
F={'start':'スタートしました！','lead':'先頭は、','n2':'2番手に、','n3':'3番手に、','next':'続いて、','mid':'ちゅうだんに、','back':'こうほうに、','last':'さいこうほうは、','str':'さあ直線！先頭は、','r200':'残り200を切った！','c3':'第3コーナーに入ります。先頭は、','c4':'第4コーナーへ。','d1600':'残り1600メートルを切りました。','d1000':'残り1000メートルを切りました。','d600':'残り600メートルを切りました。','chg':'先頭が変わった！','pop':'一番人気の、','far':'先頭からさいこうほうまで、およそ、','narab':'まったく並んだ！','epi1':'一番人気に応えました！','todoku':'届くか！'}
for i in range(1,13):
    F[f'ima{i}']=f'今、{bn[i]}手。'
    for p,r in((1,'いっちゃく'),(2,'にちゃく'),(3,'さんちゃく')):F[f'r{p}{i}']=f'{r}、{bn[i]}、'
    if i>=6:F[f'epi{i}']=f'{bn[i]}人気の、げきそう！波乱の決着です！'
# 出走前: 空模様、競馬場、レース番号、コース、ゲート
F.update({'day1':'晴れ渡る晴天の中、','day2':'雲ひとつない青空の下、','rain1':'雨上がりの空の下、','rain2':'水を含んだ馬場に、緊張が走ります。','dusk1':'夕焼けに染まる空の下、','dusk2':'沈みゆく夕日を背に、','night1':'まばゆい照明に照らされて、','night2':'夜空にきらめく照明の中、','v0':'しおみ競馬場、','v1':'たかね競馬場、','v2':'しらかば競馬場、','v3':'さくらざか競馬場、','gate1':'かくば、ゲートに収まりました。','gate2':'最後の一頭が、ゲートに入りました。'})
for n in range(1,13):F[f'R{n}']=f'第{n}レース。'
for d in (1000,1200,1400,1500,1600,1800,2000,2200,2400,2500):F[f'T{d}']=f'しば、{d}メートル。'
for d in (1000,1200,1400,1600,1700,1800):F[f'D{d}']=f'ダート、{d}メートル。'
F.update({'wolf':'こうほうから、おおかみが迫っている！','eaten':'おおかみにつかまった！','banana':'バナナが、投げ込まれた！','slip':'バナナで滑った！','quake':'地震だ！ぜんば、らくば！','gatex':'ゲートが、あかない！','met':'空から、いんせきだ！','boom2':'にとうが、いんせきに巻き込まれた！','boom3':'さんとうが、いんせきに巻き込まれた！','pit':'穴に落ちた！','foot':'騎手が、自分の足で走り出した！','boost':'きゅうかそく！','bump':'後ろの馬も、巻き込まれた！'}) # アルティメットモード
# 払戻金の場内アナウンス。金額は「千・百・十」の部品をつなぐ。最後の部品だけ「円」まで一息で言う
F.update({'kaku':'確定いたしました。','oshi':'はらいもどしきんを、おしらせいたします。','owari':'以上で、ございます。','ytan':'たんしょう。','yfuku':'ふくしょう。','ywaku':'わくれん。','yuren':'うまれん。','ywide':'ワイド。','yutan':'うまたん。','yfuku3':'さんれんぷく。','ytan3':'さんれんたん。','man':'まん、','myen':'まんえん。'})
Q=['','いち','に','さん','よん','ご','ろく','なな','はち','きゅう'];HY=['','ひゃく','にひゃく','さんびゃく','よんひゃく','ごひゃく','ろっぴゃく','ななひゃく','はっぴゃく','きゅうひゃく'];SE=['','せん','にせん','さんぜん','よんせん','ごせん','ろくせん','ななせん','はっせん','きゅうせん']
for i in range(1,13):F[f'a{i}']=f'{bn[i]}。';F[f'k{i}']=f'{num(i)}、'
for i in range(1,10):
    ju=(Q[i] if i>1 else '')+'じゅう';F[f'q{i}']=Q[i]+'、'
    for c,w in(('j',ju),('h',HY[i]),('s',SE[i])):F[f'{c}{i}']=w+'、';F[f'{c}y{i}']=w+'えん。'
for n in range(4,31):F[f'b{n}']=shin(n)+'。'
# 使い方: pip install kokoro-onnx "misaki[ja]" のうえ、kokoro-v1.0.onnx と voices-v1.0.bin を KOKORO に置いて
#   KOKORO=/path python tools/voice/build.py [分担番号 全体数]      馬名の部品を voice/ に作る(作成済みは飛ばす)
#   KOKORO=/path python tools/voice/build.py index                  位置の一覧 voice/index.js をまとめる
OUT=ROOT+'/voice';os.makedirs(OUT,exist_ok=True);SR=24000;GAP=.15
HOT={'gatex','met','boom2','boom3','pit','foot','boost','bump','wolf','eaten','banana','slip','quake','start','str','r200','chg','narab','epi1',*(f'epi{i}' for i in range(6,13)),'todoku'}
def load(): # 前に作った一覧。作り直していない分はここから引き継ぐ(決まり文句を直すときは voice/fix.mp3 を消してから作る)
    try: return json.loads(open(OUT+'/index.js').read().split('.exports=',1)[1].rsplit(';',1)[0])['clips']
    except Exception: return {}
def main():
    a=sys.argv[1:]
    if a[:1]==['say']: # 読みの確認
        from misaki import ja;g=ja.JAG2P()
        for k,t in F.items():
            p=g(t);print(k,t,p[0] if isinstance(p,tuple) else p)
        return
    if a[:1]==['index']:
        ix={'names':NAMES,'clips':{}};old=load()
        for k in ['fix']+[str(i) for i in range(len(NAMES))]: 
            f=f'{OUT}/{k}.json'
            if os.path.exists(f): ix['clips'][k]=json.load(open(f));os.remove(f)
            else: ix['clips'][k]=old[k]
        open(OUT+'/index.js','w').write('/* tools/voice/build.py が作る。各部品の[始まり, 長さ](秒) */\n(typeof module!=="undefined"?module:window.KeibaVoiceIndex={}).exports='+json.dumps(ix,ensure_ascii=False,separators=(',',':'))+';\n');return
    part,total=(int(a[0]),int(a[1])) if len(a)==2 else (0,1)
    import onnxruntime as rt;from misaki import ja;from kokoro_onnx import Kokoro
    o=rt.SessionOptions();o.intra_op_num_threads=max(1,(os.cpu_count() or 2)//total);K=os.environ['KOKORO'];k=Kokoro.from_session(rt.InferenceSession(K+'/kokoro-v1.0.onnx',o,providers=['CPUExecutionProvider']),K+'/voices-v1.0.bin');g=ja.JAG2P()
    old=load()
    def say(t,hot,solid):
        p=g(t);p=p[0] if isinstance(p,tuple) else p
        for x,y in(('βa ʨiba','haʨiba'),('joɴ ba ɴ','jombaɴ'),('ba ɕi ɴ','baɕiɴ'),('ba ɕiɴ','baɕiɴ'),('haɾe βataɾɯ','haɾeβataɾɯ'),('iʨi toː','iʔtoː'),('kʲiɾʲi maɕi','kʲiɾʲimaɕi'),('osamaɾʲi maɕi','osamaɾʲimaɕi'),('haiɾʲi maɕi','haiɾʲimaɕi'),('teɾasa ɾe te','teɾasaɾete'),('sakɯɾa ʣa ka','sakɯɾaʣaka'),('ɕio mʲi','ɕiomʲi'),('ɕi ba,','ɕiba,')):p=p.replace(x,y)
        if solid: p=p.replace(' ','') # 数字や式別は、途中で切れないように一息で言う
        w,_=k.create(p,voice='jm_kumo',speed=1.12 if hot else 1.18,is_phonemes=True)
        w=w/np.abs(w).max()*.85;on=np.where(np.abs(w)>.02)[0];w=w[max(0,on[0]-240):on[-1]+720]
        if hot: # 興奮した調子: 高さと速さを一緒に上げる
            n=int(len(w)/1.17);w=np.interp(np.linspace(0,len(w)-1,n),np.arange(len(w)),w)
        return w
    def put(key,items):
        if os.path.exists(f'{OUT}/{key}.mp3') and (os.path.exists(f'{OUT}/{key}.json') or key in old):return
        z=np.zeros(int(SR*GAP));buf=[z];pos=len(z);ix={}
        for n,t,h in items:
            w=say(t,h,key=='fix' and bool(re.match(r'(y[a-z]+3?|man|myen|kaku|[akq]\d+|[jhs]y?\d)$',n)));ix[n]=[round(pos/SR,3),round(len(w)/SR,3)];buf+=[w,z];pos+=len(w)+len(z)
        d=(np.clip(np.concatenate(buf),-1,1)*32767).astype('<i2').tobytes()
        subprocess.run(['ffmpeg','-y','-loglevel','error','-f','s16le','-ar',str(SR),'-ac','1','-i','-','-b:a','40k',f'{OUT}/{key}.mp3'],input=d,check=True);json.dump(ix,open(f'{OUT}/{key}.json','w'))
    if part==0: put('fix',[(n,t,n in HOT) for n,t in F.items()])
    for i,n in enumerate(NAMES):
        if i%total==part: put(str(i),[(v,t.format(n),v!='c') for v,t in VAR.items()])
main()
