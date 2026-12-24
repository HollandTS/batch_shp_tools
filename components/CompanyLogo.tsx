import React from 'react';

const LOGO_URL = 'https://raw.githubusercontent.com/HollandTS/retro_building_generator/refs/heads/main/logo/sugarkane_logo.png';

export const CompanyLogo: React.FC = () => {
  return (
    <div className="flex items-center ml-auto pl-4 shrink-0 py-1" id="tabbar-company-logo">
      <img
        src={LOGO_URL}
        alt="Sugarkane Logo"
        className="h-8 w-auto object-contain max-w-[140px]"
        referrerPolicy="no-referrer"
      />
    </div>
  );
};
