from http.server import BaseHTTPRequestHandler,ThreadingHTTPServer
from pathlib import Path
from tempfile import TemporaryDirectory
import json, re, sys, importlib.util
import subprocess, shutil, urllib.parse as url, mimetypes
from PIL import Image,ImageOps,ImageDraw,ImageFont,ImageColor,ImageChops as C
Image.MAX_IMAGE_PIXELS=32000000

class Invalid(Exception):pass

def render(src,q):
    k=q['tool']
    def number(name,lo,hi):
        v=float(q[name])
        if not lo<=v<=hi:raise Invalid(f'{name.capitalize()} must be between {lo} and {hi}.')
        return v
    cmd=['ffmpeg','-nostdin','-v','error','-xerror','-protocol_whitelist','file','-format_whitelist','wav,mp3,flac,ogg,mov,matroska,webm,aac,aiff,image2,png_pipe','-i',str(src)]
    def ff(args,ext):
        out=src.with_suffix('.'+ext)
        subprocess.run([*cmd,'-abort_on','empty_output',*args,'-map_metadata','-1','-threads','4',str(out)],check=True,timeout=600)
        if not out.stat().st_size:raise Invalid('No media in this range.')
        return out
    if k in ('png','cover','wave') and not re.fullmatch('#[0-9a-fA-F]{6}',q['color']):raise Invalid('Choose a valid color.')
    if k=='key':
        py=Path(sys.executable) if importlib.util.find_spec('numpy') else Path.home()/'.cache/codex-runtimes/codex-primary-runtime/dependencies/python/python.exe'
        if not py.exists():raise Invalid('The local NumPy runtime is unavailable.')
        pcm=ff(['-t','120','-vn','-ac','1','-ar','11025','-f','f32le'],'raw')
        info=json.loads(subprocess.check_output([str(py),str(Path(__file__).with_name('analysis.py')),str(pcm)],timeout=100))
        if 'error' in info:raise Invalid(info['error'])
        out=src.with_suffix('.json')
        out.write_text(json.dumps(info))
        return out
    if k=='convert':
        ext=q['format']
        if ext not in ('mp3','wav','m4a','flac','ogg','opus'):raise ValueError()
        return ff(['-vn','-map','0:a:0'],ext)
    if k=='normalize':
        stats=subprocess.run([*cmd,'-v','info','-vn','-af','loudnorm=I=-14:TP=-1.5:LRA=11:print_format=json','-f','null','-'],stderr=subprocess.PIPE,timeout=600,check=True).stderr.decode(errors='replace')
        data=json.loads(re.findall(r'\{\s*"input_i".*?\}',stats,re.S)[-1])
        if not -99<float(data['input_i'])<=0:raise Invalid('No measurable loudness. Use a longer, audible clip.')
        af='loudnorm=I=-14:TP=-1.5:LRA=11:measured_I={input_i}:measured_TP={input_tp}:measured_LRA={input_lra}:measured_thresh={input_thresh}:offset={target_offset}:linear=true'.format(**data)
        return ff(['-vn','-af',af,'-ar','48000'],'wav')
    if k in ('trim','beat'):
        start=number('start',0,86400)
        length=number('length',0.1,86400)
        af=f'atrim=start={start}:duration={length},asetpts=PTS-STARTPTS'
        if k=='beat':
            # Fade from the actual end even if the requested clip runs past EOF.
            if length>120:raise Invalid('Beat previews are limited to 120 seconds.')
            af+=f',aresample=44100,aformat=channel_layouts=stereo,afade=in:d={min(.1,length/4)},areverse,afade=in:d={min(1,length/3)},areverse'
        return ff(['-vn','-af',af],'mp3' if k=='beat' else 'wav')
    video=['-c:v','libx264','-preset','veryfast','-pix_fmt','yuv420p','-movflags','+faststart']
    if k=='wave':
        color=ImageColor.getrgb(q['color'])
        return ff(['-filter_complex','[0:a]aformat=channel_layouts=mono,showwaves=s=1280x720:mode=cline:rate=30:scale=sqrt:colors=0x%02x%02x%02x,format=yuv420p[v]'%color,'-map','[v]','-map','0:a:0','-c:a','aac',*video],'mp4')
    with Image.open(src,formats=['PNG','JPEG','WEBP']) as raw:
        if raw.width*raw.height>32000000:raise Invalid('Use an image up to 32 megapixels.')
        if k=='up' and raw.width*raw.height>12000000:raise Invalid('Upscaling supports up to 12 megapixels.')
        if getattr(raw,'is_animated',False):raise Invalid('Use a still image, not an animated file.')
        im=ImageOps.exif_transpose(raw).convert('RGBA')
    def fit(size):return ImageOps.fit(im,size,Image.Resampling.LANCZOS)
    if k in ('canvas','animate'):
        w,h=(540,960) if k=='canvas' else (1080,1080)
        src=src.with_suffix('.png')
        cmd[-1]=str(src)
        fit((w*3,h*3)).convert('RGB').save(src)
        return ff(['-vf',f"zoompan=z='1.04-0.04*cos(2*PI*on/180)':x='iw/2-iw/zoom/2':y='ih/2-ih/zoom/2':d=180:s={w}x{h}:fps=30",*video],'mp4')
    if k=='banner' and q['platform'] not in ('Spotify','SoundCloud'):raise Invalid('Select a header platform.')
    if k=='banner':im=fit((2660,1140) if q['platform']=='Spotify' else (2480,520))
    elif k=='up':
        if im.width*im.height>12000000:raise ValueError()
        im=im.resize((im.width*2,im.height*2),Image.Resampling.LANCZOS)
    elif k=='png':
        diff=C.difference(im.convert('RGB'),Image.new('RGB',im.size,q['color'])).split()
        t=number('tolerance',0,255)
        im.putalpha(C.darker(im.getchannel('A'),C.lighter(C.lighter(*diff[:2]),diff[2]).point(lambda x:255 if x>t else 0)))
    elif k=='cover':
        im=fit((3000,3000))
        d=ImageDraw.Draw(im)
        title=q.get('title','').strip()
        if not 0<len(title)<=60:raise Invalid('Enter a cover title of 1 to 60 characters.')
        font=ImageFont.truetype('arialbd.ttf',300)
        font=font.font_variant(size=int(300*min(1,2600/max(1,font.getlength(title)))))
        d.text((150,2800),title,font=font,anchor='ls',fill=q['color'],stroke_width=4,stroke_fill='black')
    else:raise ValueError()
    out=src.with_suffix('.png')
    im.save(out)
    return out

class Handler(BaseHTTPRequestHandler):
    def do_GET(self):
        if self.headers.get('Host')!='127.0.0.1:8765':return self.send_error(403)
        if self.path!='/':return self.send_error(404)
        self.send_response(200)
        self.send_header('Content-Type','text/html; charset=utf-8')
        self.end_headers()
        self.wfile.write(Path(__file__).with_name('index.html').read_bytes())
    def do_POST(self):
        if self.headers.get('Host')!='127.0.0.1:8765' or self.headers.get('X-Skydive')!='1':return self.send_error(403)
        n=int(self.headers.get('Content-Length',0))
        if not 0<n<=524288000:return self.send_error(413)
        with TemporaryDirectory() as tmp:
            src=Path(tmp)/'input'
            with src.open('wb') as f:
                while n:
                    b=self.rfile.read(min(n,1048576))
                    if not b:return
                    f.write(b)
                    n-=len(b)
            try:out=render(src,dict(url.parse_qsl(url.urlsplit(self.path).query)))
            except Exception as e:
                msg='Unsupported or damaged media. Check the file and settings.'
                if isinstance(e,Invalid):msg=str(e)
                elif isinstance(e,subprocess.TimeoutExpired):msg='Processing timed out. Try a shorter file.'
                elif isinstance(e,subprocess.CalledProcessError) and any(t in self.path for t in ('tool=trim','tool=beat')):msg='Check the audio format and make sure the start is before the end of the file.'
                self.send_response(422)
                self.send_header('Content-Type','text/plain')
                self.end_headers()
                self.wfile.write(msg.encode())
                return
            self.send_response(200)
            self.send_header('Content-Type',{'.m4a':'audio/mp4','.opus':'audio/ogg','.ogg':'audio/ogg','.flac':'audio/flac','.wav':'audio/wav'}.get(out.suffix,mimetypes.guess_type(out.name)[0] or 'application/octet-stream'))
            self.send_header('Content-Length',str(out.stat().st_size))
            self.send_header('X-Ext',out.suffix)
            self.end_headers()
            with out.open('rb') as f:shutil.copyfileobj(f,self.wfile)
if __name__=='__main__':ThreadingHTTPServer(('127.0.0.1',8765),Handler).serve_forever()


