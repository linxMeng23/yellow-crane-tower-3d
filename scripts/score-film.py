"""Synthesize the optional website film's original score without samples."""
import numpy as np
from scipy.io.wavfile import write
from scipy.signal import butter,sosfilt

rate=48000;seconds=24;N=rate*seconds
mix=np.zeros((N,2),dtype=np.float32)
rng=np.random.default_rng(55320)

def put(at,s,amp,pan):
 start=int(at*rate)
 for d,a,p in [(0,1,pan),(.09,.14,-pan),(.211,.09,pan-.16),(.374,.047,-.38)]:
  i=start+int(d*rate);j=min(N,i+len(s));n=j-i
  if n>0:mix[i:j,0]+=s[:n]*a*amp*(.64+p*.36);mix[i:j,1]+=s[:n]*a*amp*(.64-p*.36)

def instr(time,key,span,amp,style,pan=0):
 t=np.arange(round(span*rate))/rate
 f=440*2**((key-69)/12)
 phase=2*np.pi*f*t
 if style=='plucked':
  wave=sum(a*np.sin(phase*j*(1+.00013*j*j)+.21*j)*np.exp(-t*(1.72+j*.60)) for j,a in enumerate((1,.37,.13,.19,.042,.048,.025),1))
  wave*=np.minimum(t*170,1)*np.minimum((span-t)*4,1)
 elif style=='breath':
  wobble=phase+.22*np.sin(2*np.pi*5.13*t)*(1-np.exp(-t*1.32))
  wave=(np.sin(wobble)+.37*np.sin(wobble*2)+.08*np.sin(wobble*3))*(.88+.12*np.sin(t*3.18))
  wave*=np.minimum(t*4.3,1)*np.minimum((span-t)*3.3,1)
 else:
  wave=(np.sin(phase)+.23*np.sin(phase*1.002)+.09*np.sin(phase*2.004))
  wave*=np.minimum(1,t*1.65)**1.7*np.minimum(1,(span-t)*.75)**1.5
 put(time,wave,amp,pan)

x=np.arange(N)/rate
wind=sosfilt(butter(2,(95,840),btype='bandpass',fs=rate,output='sos'),rng.normal(size=N))
put(0,wind*(.021+.013*np.sin(x*.92)),.69,-.43)
for t,k in [(.5,50),(1.48,57),(2.14,60),(3.05,62),(4.26,64),(5.34,67),(6.21,69),(6.87,72),(7.73,74),(8.63,76),(10.09,74),(11.1,72),(12.38,69),(13.79,67),(14.34,64),(15.42,62),(16.7,64),(17.46,67),(18.37,69),(19.03,72),(20.10,74),(21.22,72),(22.45,62)]:
 instr(t,k,2.55,.126,'plucked',.53*np.sin(t*.46))
for t,k,l in [(4.52,74,2.61),(7.53,79,2.65),(11.29,76,1.79),(13.23,74,2.85),(17.64,76,2.37),(20.01,79,2.72)]:
 instr(t,k,l,.059,'breath',-.62)
for t,ks,d in [(0,[38,45,55],6),(4.5,[43,50,57],6),(9.2,[41,48,55],6),(13.8,[38,45,55],7),(18.5,[43,50,57,62],5.5)]:
 for j,k in enumerate(ks):instr(t+j*.17,k,d,.029,'pad',(-1)**j*.24)
en=np.minimum(1,x/.72)*np.minimum(1,(seconds-x)/.75)
mix=np.tanh(mix*2.05)*en[:,None]
write('test-results/film-score.wav',rate,(32760*mix).astype(np.int16))
