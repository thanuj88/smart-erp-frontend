import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';

const CheckinPrintLayer = ({ job, onDone }) => {
  const onDoneRef = useRef(onDone);
  onDoneRef.current = onDone;

  useEffect(() => {
    if (!job) return undefined;
    let finished = false;
    const finish = () => {
      if (finished) return;
      finished = true;
      window.removeEventListener('afterprint', finish);
      onDoneRef.current?.();
    };
    window.addEventListener('afterprint', finish);
    window.print();
    const timer = window.setTimeout(finish, 20000);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('afterprint', finish);
    };
  }, [job]);

  if (!job) return null;

  return createPortal(
    <div id="checkin-print-root" className="checkin-print-root">
      <p className="checkin-print-store">{job.store}</p>
      <p className="checkin-print-label">{job.label}</p>
      <p className="checkin-print-code">{job.code}</p>
      {job.resource ? <p className="checkin-print-line">{job.resource}</p> : null}
      {job.packageName ? <p className="checkin-print-line">{job.packageName}</p> : null}
      {job.guest ? <p className="checkin-print-line">{job.guest}</p> : null}
      {job.when ? <p className="checkin-print-line">{job.when}</p> : null}
    </div>,
    document.body
  );
};

export default CheckinPrintLayer;
