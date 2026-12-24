import React from 'react';
import { RGB } from '../types';
import { X } from 'lucide-react';

interface SelectedColorChipProps {
  index: number;
  color?: RGB;
  onRemove: () => void;
}

export const SelectedColorChip: React.FC<SelectedColorChipProps> = ({ index, color, onRemove }) => {
  return (
    <div 
      onClick={onRemove}
      className="group relative w-5 h-5 rounded border border-neutral-800 cursor-pointer overflow-hidden shrink-0"
      style={{ backgroundColor: color ? `rgb(${color.r},${color.g},${color.b})` : '#000' }}
      title={`Index ${index} - click to remove`}
    >
      <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 flex items-center justify-center transition-opacity">
        <X className="w-3 h-3 text-white" />
      </div>
    </div>
  );
};
