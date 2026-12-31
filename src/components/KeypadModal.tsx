import { useState } from 'react';
import { X } from 'lucide-react';
import { ps1Audio } from '../game/ps1Audio';

interface KeypadModalProps {
  label: string;
  expectedCode: string;
  onSuccess: () => void;
  onCancel: () => void;
}

export function KeypadModal({ label, expectedCode, onSuccess, onCancel }: KeypadModalProps) {
  const [input, setInput] = useState('');
  const [status, setStatus] = useState<'idle' | 'err' | 'ok'>('idle');

  const pressDigit = (d: string) => {
    if (status === 'ok' || input.length >= 4) return;
    ps1Audio.playKeypadBeep('press');
    setStatus('idle');
    setInput((prev) => prev + d);
  };

  const clear = () => {
    ps1Audio.playKeypadBeep('press');
    setStatus('idle');
    setInput('');
  };

  const submit = () => {
    if (input === expectedCode) {
      ps1Audio.playKeypadBeep('ok');
      setStatus('ok');
      setTimeout(() => onSuccess(), 320);
    } else {
      ps1Audio.playKeypadBeep('err');
      setStatus('err');
      setTimeout(() => {
        setInput('');
        setStatus('idle');
      }, 550);
    }
  };

  const digits = ['1', '2', '3', '4', '5', '6', '7', '8', '9'];

  return (
    <div className="fixed inset-0 z-50 bg-[#080a0a]/88 flex items-center justify-center p-4">
      <div className="w-full max-w-xs bg-[#181c1d] border-2 border-[#4e5855] p-5 space-y-4 shadow-2xl">
        <div className="flex items-center justify-between">
          <div className="text-sm text-[#e6ece6] tracking-wider uppercase">{label}</div>
          <button onClick={onCancel} aria-label="Close keypad" className="text-[#8d9690] hover:text-white cursor-pointer">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div
          className={`h-12 flex items-center justify-center text-2xl tracking-[0.45em] border ${
            status === 'ok'
              ? 'bg-[#172b1c] border-[#52d675] text-[#8ef5a7]'
              : status === 'err'
                ? 'bg-[#2b1514] border-[#e64539] text-[#ff877d]'
                : 'bg-[#0b0e0f] border-[#38403e] text-[#c8e0b8]'
          }`}
        >
          {input.padEnd(4, '_')}
        </div>

        <div className="grid grid-cols-3 gap-2">
          {digits.map((d) => (
            <button
              key={d}
              onClick={() => pressDigit(d)}
              className="py-3 bg-[#242a2b] border border-[#3e4845] text-[#eef2ee] text-lg hover:bg-[#313a3b] cursor-pointer"
            >
              {d}
            </button>
          ))}
          <button
            onClick={clear}
            className="py-3 bg-[#2b201d] border border-[#5e3e34] text-[#e6b3a5] text-xs hover:bg-[#3a2a26] cursor-pointer"
          >
            CLR
          </button>
          <button
            onClick={() => pressDigit('0')}
            className="py-3 bg-[#242a2b] border border-[#3e4845] text-[#eef2ee] text-lg hover:bg-[#313a3b] cursor-pointer"
          >
            0
          </button>
          <button
            onClick={submit}
            className="py-3 bg-[#2a382c] border border-[#729976] text-[#d9f0d8] text-xs hover:bg-[#374a3a] cursor-pointer"
          >
            ENT
          </button>
        </div>
      </div>
    </div>
  );
}
