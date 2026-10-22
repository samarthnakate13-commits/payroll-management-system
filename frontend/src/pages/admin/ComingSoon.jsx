import React from 'react';

export default function ComingSoon({ title = 'Coming Soon' }) {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-3xl font-bold text-[#1F2933] tracking-tight">{title}</h1>
        <p className="text-sm text-[#5B6470] mt-1 font-normal">This section is being built</p>
      </div>

      <div className="bg-[#FFFDF8] border border-[#E8DCC4] rounded-2xl p-10 text-center shadow-xs">
        <p className="text-base text-[#5B6470]">This section is being built</p>
      </div>
    </div>
  );
}
