import React from 'react';

export const Table = ({ headers = [], children, className = '' }) => {
  return (
    <div className={`overflow-x-auto w-full max-w-full rounded-xl border border-coastal-line dark:border-slate-800 ${className}`}>
      <table className="w-full min-w-[720px] text-left text-sm border-collapse">
        <thead className="bg-gradient-to-r from-[#EEF7FB] via-[#F2FAF8] to-[#FAF6EC] dark:from-slate-800/80 dark:via-slate-800/80 dark:to-slate-800/80 text-[11px] uppercase text-slate-600 dark:text-slate-400 font-semibold tracking-wider border-b border-coastal-line dark:border-slate-800">
          <tr>
            {headers.map((header, idx) => (
              <th key={idx} scope="col" className="px-4 py-3 whitespace-nowrap">
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-slate-100 dark:divide-slate-800 bg-white dark:bg-slate-900">
          {children}
        </tbody>
      </table>
    </div>
  );
};

export const TableRow = ({ children, className = '', onClick }) => {
  return (
    <tr
      onClick={onClick}
      className={`transition-colors duration-150 ${
        onClick
          ? 'cursor-pointer hover:bg-[#F1F9FA] dark:hover:bg-slate-800/50'
          : 'hover:bg-[#F5FAF9]/75 dark:hover:bg-slate-800/30'
      } ${className}`}
    >
      {children}
    </tr>
  );
};

export const TableCell = ({ children, className = '', nowrap = false }) => {
  return (
    <td
      className={`px-4 py-3.5 align-middle text-slate-700 dark:text-slate-200 ${
        nowrap ? 'whitespace-nowrap' : 'whitespace-normal break-words'
      } ${className}`}
    >
      {children}
    </td>
  );
};
