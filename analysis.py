"""Estimate tempo and major/minor key. PCM input is 11025 Hz mono float."""
import numpy as np
import sys,json

def tempo(onsets):
    if len(onsets)<800 or onsets.max()<1e-6:return None
    onsets=np.convolve(onsets,[1,4,6,4,1],mode="same")
    x=onsets-onsets.mean()
    power=x@x
    if power<1e-8:return None
    scores=np.array([x[:-i]@x[i:]/power for i in range(1,112)])
    # Favor the first strong peak over a near-identical half-tempo peak.
    candidates=[i for i in range(29,109) if scores[i]>=max(scores[i-1],scores[i+1],.19)]
    if not candidates:return None
    peak=max(scores[i] for i in candidates)
    i=next(i for i in candidates if scores[i]>=peak*.89)
    a,b,c=scores[i-1:i+2]
    lag=i+1+(.5*(a-c)/(a-2*b+c) if a+c<2*b else 0)
    return round(60*11025/110/lag,1)

def key(chroma):
    # Krumhansl-Kessler major/minor profiles
    scores=[]
    for mode,weights in [('major',[6.35,2.23,3.48,2.33,4.38,4.09,2.52,5.19,2.39,3.66,2.29,2.88]),('minor',[6.33,2.68,3.52,5.38,2.6,3.53,2.54,4.75,3.98,2.69,3.34,3.17])]:
        if np.std(chroma)<1e-8 or (chroma>chroma.max()*.13).sum()<3:return None
        for i,n in enumerate('C C# D D# E F F# G G# A A# B'.split()):
            scores.append((np.corrcoef(chroma,np.roll(weights,i))[0,1],n+' '+mode))
    scores.sort(reverse=True)
    return scores[0][1] if scores[0][0]>.55 and scores[0][0]-scores[1][0]>.035 else None

def analyze(x):
    if len(x)<11025*3:return {'error':'Use at least 3 seconds of audio, preferably 20 or more.'}
    if np.max(np.abs(x))<.0001:return {'error':'No audible signal detected.'}
    frames=np.lib.stride_tricks.sliding_window_view(x,1024)[::110]
    onset=[]
    prev=np.zeros(513)
    for i in range(0,len(frames),512):
        s=np.log1p(10*np.abs(np.fft.rfft(frames[i:i+512]*np.hanning(1024))))
        onset.extend(np.maximum(0,np.diff(s,axis=0,prepend=prev[None,:])).mean(axis=1))
        prev=s[-1]
    chroma=np.zeros(12)
    freq=np.fft.rfftfreq(8192,1/11025)
    for frame in np.lib.stride_tricks.sliding_window_view(x,8192)[::4096]:
        spectrum=np.abs(np.fft.rfft(frame*np.hanning(8192)))
        peaks=np.where((spectrum>np.roll(spectrum,1))&(spectrum>np.roll(spectrum,-1))&(freq>60)&(freq<2000)&(spectrum>spectrum.max()*.08))[0]
        notes=np.rint(69+12*np.log2(freq[peaks]/440)).astype(int)%12
        chroma+=np.bincount(notes,weights=np.sqrt(spectrum[peaks]),minlength=12)
    return {'bpm':tempo(np.array(onset)),'key':key(chroma)}

if __name__=='__main__':
    print(json.dumps(analyze(np.fromfile(sys.argv[1],dtype='<f4'))))

