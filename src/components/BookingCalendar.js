import React, { useEffect, useMemo, useState } from 'react';
import PropTypes from 'prop-types';
import { useTranslation } from 'react-i18next';
import { useAuth } from '../contexts/AuthContext';
import { localDate, timeLabel } from '../utils/bookingTime';
import {
  defaultMinutes,
  gridWindow,
  layoutDayEvents,
  parseDate,
  periodTitle,
  resourceColor,
  shiftAnchor,
  sliceOnDay,
  visibleBounds,
  withSharedFill,
  isWalkInCheckin,
} from '../utils/bookingCalendar';

const HIDDEN = new Set(['cancelled', 'no_show']);

function dayEvents(bookings, dayIso) {
  return bookings
    .filter((booking) => !HIDDEN.has(booking.status) && !isWalkInCheckin(booking))
    .map((booking) => {
      const slice = sliceOnDay(booking, dayIso);
      if (!slice) return null;
      return { ...slice, booking };
    })
    .filter(Boolean)
    .sort((a, b) => a.start - b.start || a.end - b.end);
}

function BookingCalendar({
  view,
  anchor,
  bookings: rawBookings,
  resources,
  selectedId,
  loading,
  onViewChange,
  onAnchorChange,
  onSelect,
  onCreate,
  children,
}) {
  const { t, i18n } = useTranslation();
  const { term } = useAuth();
  const [now, setNow] = useState(() => new Date());
  const [openDay, setOpenDay] = useState(null);
  const bookings = useMemo(() => withSharedFill(rawBookings, resources), [rawBookings, resources]);
  const bounds = useMemo(() => visibleBounds(anchor, view), [anchor, view]);
  const today = localDate(now);
  const title = periodTitle(anchor, bounds.days, view, i18n.language);
  const grid = useMemo(
    () => (view === 'week' ? gridWindow(resources, bounds.days, bookings.filter((booking) => !isWalkInCheckin(booking))) : null),
    [view, resources, bounds.days, bookings]
  );

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60 * 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    setOpenDay(null);
  }, [anchor, view]);

  const move = (direction) => onAnchorChange(shiftAnchor(anchor, view, direction));

  return (
    <section className="bkcal card" aria-label={t('bookings')} aria-busy={loading}>
      <div className="bkcal-toolbar">
        <div className="bkcal-nav">
          <button type="button" className="bkcal-icon" onClick={() => move(-1)} aria-label={t('previous')}>
            <i className="bi bi-chevron-left" />
          </button>
          <button type="button" className="bkcal-icon" onClick={() => move(1)} aria-label={t('next')}>
            <i className="bi bi-chevron-right" />
          </button>
          <button type="button" className="btn btn-outline-secondary btn-sm bkcal-today" onClick={() => onAnchorChange(localDate())}>
            {t('today')}
          </button>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            disabled={resources.length === 0}
            onClick={() => onCreate(anchor, null)}
          >
            {t('newBooking')}
          </button>
        </div>
        <h2 className="bkcal-title">{title}</h2>
        <div className="bkcal-switch" role="group" aria-label={t('view')}>
          <button type="button" aria-pressed={view === 'week'} onClick={() => onViewChange('week')}>{t('week')}</button>
          <button type="button" aria-pressed={view === 'month'} onClick={() => onViewChange('month')}>{t('month')}</button>
        </div>
      </div>

      {children}

      <div className={`bkcal-scroll is-fit${loading ? ' is-loading' : ''}`}>
        {view === 'month' ? (
          <MonthView
            days={bounds.days}
            anchor={anchor}
            today={today}
            bookings={bookings}
            resources={resources}
            selectedId={selectedId}
            openDay={openDay}
            locale={i18n.language}
            onOpenDay={setOpenDay}
            onSelect={onSelect}
            onCreate={onCreate}
            onOpenWeek={(iso) => {
              onAnchorChange(iso);
              onViewChange('week');
            }}
          />
        ) : (
          <WeekView
            days={bounds.days}
            today={today}
            now={now}
            bookings={bookings}
            resources={resources}
            selectedId={selectedId}
            grid={grid}
            locale={i18n.language}
            onSelect={onSelect}
            onCreate={onCreate}
          />
        )}
      </div>

      {resources.length > 0 && (
        <div className="bkcal-legend">
          <span className="bkcal-legend-title">{term('resources')}</span>
          {resources.map((resource) => {
            const color = resourceColor(resources, resource.id);
            return (
              <span key={resource.id} className="bkcal-legend-item">
                <i style={{ background: color.border }} />
                {resource.name}
              </span>
            );
          })}
        </div>
      )}
    </section>
  );
}

function MonthView({
  days,
  anchor,
  today,
  bookings,
  resources,
  selectedId,
  openDay,
  locale,
  onOpenDay,
  onSelect,
  onCreate,
  onOpenWeek,
}) {
  const { t } = useTranslation();
  const anchorDate = parseDate(anchor);
  const headers = days.slice(0, 7);
  const weeks = Math.max(1, Math.round(days.length / 7));

  return (
    <div className="bkcal-month" role="grid" style={{ '--bkcal-weeks': weeks }}>
      {headers.map((day) => (
        <div key={localDate(day)} className="bkcal-dow" role="columnheader">
          {day.toLocaleDateString(locale, { weekday: 'short' })}
        </div>
      ))}
      {days.map((day, index) => {
        const iso = localDate(day);
        const events = dayEvents(bookings, iso);
        const limit = events.length > 3 ? 2 : events.length;
        const shown = events.slice(0, limit);
        const hidden = events.slice(limit);
        const outside = day.getMonth() !== anchorDate.getMonth();
        const late = Math.floor(index / 7) >= weeks - 2;
        return (
          <div
            key={iso}
            className={[
              'bkcal-day',
              outside ? 'is-out' : '',
              iso === today ? 'is-today' : '',
              openDay === iso ? 'is-open' : '',
              late ? 'is-late' : '',
            ].filter(Boolean).join(' ')}
            role="gridcell"
            title={t('doubleClickNew')}
            onDoubleClick={() => onCreate(iso, defaultMinutes(resources, day))}
          >
            <button
              type="button"
              className="bkcal-day-num"
              aria-current={iso === today ? 'date' : undefined}
              aria-label={t('openWeekOf', { date: day.toLocaleDateString(locale, { day: 'numeric', month: 'long' }) })}
              onClick={(event) => {
                event.stopPropagation();
                onOpenWeek(iso);
              }}
              onDoubleClick={(event) => event.stopPropagation()}
            >
              {day.getDate()}
            </button>
            {shown.map((entry) => (
              <EventChip
                key={entry.booking.id}
                entry={entry}
                resources={resources}
                selected={String(selectedId) === String(entry.booking.id)}
                compact
                onSelect={(booking) => {
                  onOpenDay(null);
                  onSelect(booking);
                }}
              />
            ))}
            {hidden.length > 0 && (
              <button
                type="button"
                className="bkcal-more"
                onClick={(event) => {
                  event.stopPropagation();
                  onOpenDay(openDay === iso ? null : iso);
                }}
                onDoubleClick={(event) => event.stopPropagation()}
              >
                {t('moreBookings', { count: hidden.length })}
              </button>
            )}
            {openDay === iso && (
              <div className="bkcal-overflow" onClick={(event) => event.stopPropagation()}>
                {hidden.map((entry) => (
                  <EventChip
                    key={entry.booking.id}
                    entry={entry}
                    resources={resources}
                    selected={String(selectedId) === String(entry.booking.id)}
                    compact
                    onSelect={(booking) => {
                      onOpenDay(null);
                      onSelect(booking);
                    }}
                  />
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

function WeekView({
  days,
  today,
  now,
  bookings,
  resources,
  selectedId,
  grid,
  locale,
  onSelect,
  onCreate,
}) {
  const { t } = useTranslation();
  if (!grid) return null;
  const span = Math.max(grid.end - grid.start, 60);
  const topPct = (minutes) => `${((minutes - grid.start) / span) * 100}%`;
  const hours = [];
  for (let minutes = grid.start; minutes <= grid.end; minutes += 60) hours.push(minutes);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();
  const showNow = today >= localDate(days[0]) && today <= localDate(days[6]) && nowMinutes >= grid.start && nowMinutes <= grid.end;

  return (
    <div className="bkcal-week">
      <div className="bkcal-week-head">
        <div />
        {days.map((day) => {
          const iso = localDate(day);
          return (
            <div key={iso} className={`bkcal-head-day${iso === today ? ' is-today' : ''}`}>
              <div className="bkcal-dow-label">{day.toLocaleDateString(locale, { weekday: 'short' })}</div>
              <div className="bkcal-head-num" aria-current={iso === today ? 'date' : undefined}>{day.getDate()}</div>
            </div>
          );
        })}
      </div>
      <div className="bkcal-week-body">
        <div className="bkcal-hours">
          {hours.filter((minutes) => minutes < grid.end).map((minutes) => (
            <span key={minutes} className="bkcal-hour" style={{ top: topPct(minutes) }}>
              {timeLabel(minutes)}
            </span>
          ))}
        </div>
        {days.map((day) => {
          const iso = localDate(day);
          const placed = layoutDayEvents(dayEvents(bookings, iso));
          return (
            <div key={iso} className={`bkcal-col${iso === today ? ' is-today' : ''}`}>
              {hours.filter((minutes) => minutes > grid.start).map((minutes) => (
                <span
                  key={minutes}
                  className="bkcal-line"
                  style={{ top: topPct(minutes) }}
                />
              ))}
              {hours.filter((minutes) => minutes < grid.end).map((minutes) => (
                <span
                  key={`half-${minutes}`}
                  className="bkcal-line is-half"
                  style={{ top: topPct(minutes + 30) }}
                />
              ))}
              <div
                className="bkcal-hit"
                title={t('doubleClickNew')}
                onDoubleClick={(event) => {
                  const rect = event.currentTarget.getBoundingClientRect();
                  const offset = event.clientY - rect.top;
                  const raw = grid.start + (offset / Math.max(rect.height, 1)) * span;
                  const snapped = Math.floor(raw / 30) * 30;
                  const minutes = Math.min(grid.end - 30, Math.max(grid.start, snapped));
                  onCreate(iso, minutes);
                }}
              />
              {placed.map((entry) => (
                <EventBlock
                  key={entry.booking.id}
                  entry={entry}
                  resources={resources}
                  windowStart={grid.start}
                  windowSpan={span}
                  selected={String(selectedId) === String(entry.booking.id)}
                  onSelect={onSelect}
                />
              ))}
            </div>
          );
        })}
        {showNow && (
          <div className="bkcal-now" style={{ top: topPct(nowMinutes) }} />
        )}
      </div>
    </div>
  );
}

function fillLabel(booking, t) {
  if (!booking.fill || !booking.fill.capacity) return null;
  return t('placesTaken', booking.fill);
}

function EventStatusBadge({ status }) {
  const { t } = useTranslation();
  if (status === 'pending') {
    return <span className="bkcal-status-badge badge rounded-pill text-bg-warning">{t('pendingStatus')}</span>;
  }
  if (status === 'reserved' || status === 'confirmed') {
    return <span className="bkcal-status-badge badge rounded-pill text-bg-success">{t('confirmed')}</span>;
  }
  return null;
}

function EventChip({ entry, resources, selected, compact, onSelect }) {
  const { t } = useTranslation();
  const color = resourceColor(resources, entry.booking.resource_id);
  const name = entry.booking.customer_name || entry.booking.package_name || t('walkIn');
  const label = `${timeLabel(entry.start)} ${name}`;
  return (
    <button
      type="button"
      className={[
        'bkcal-chip',
        selected ? 'is-selected' : '',
        `is-${entry.booking.status}`,
        entry.booking.badge ? `is-${entry.booking.badge}` : '',
      ].filter(Boolean).join(' ')}
      style={{ '--chip-bg': color.bg, '--chip-border': color.border }}
      title={`${label} · ${entry.booking.resource_name || ''}${fillLabel(entry.booking, t) ? ` · ${fillLabel(entry.booking, t)}` : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(entry.booking);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span className="bkcal-chip-label">{compact ? label : name}</span>
      <EventStatusBadge status={entry.booking.status} />
    </button>
  );
}

function EventBlock({ entry, resources, windowStart, windowSpan, selected, onSelect }) {
  const { t } = useTranslation();
  const color = resourceColor(resources, entry.booking.resource_id);
  const name = entry.booking.customer_name || entry.booking.package_name || t('walkIn');
  const endLabel = entry.end >= 24 * 60 ? '24:00' : timeLabel(entry.end);
  const fill = fillLabel(entry.booking, t);
  const fillFull = entry.booking.fill && entry.booking.fill.used >= entry.booking.fill.capacity;
  const top = ((entry.start - windowStart) / windowSpan) * 100;
  const height = Math.max(((entry.end - entry.start) / windowSpan) * 100, 3);
  return (
    <button
      type="button"
      className={[
        'bkcal-event',
        selected ? 'is-selected' : '',
        `is-${entry.booking.status}`,
        entry.booking.badge ? `is-${entry.booking.badge}` : '',
      ].filter(Boolean).join(' ')}
      style={{
        top: `calc(${top}% + 1px)`,
        height: `max(calc(${height}% - 3px), 18px)`,
        left: `calc(${(entry.col / entry.cols) * 100}% + 3px)`,
        width: `calc(${100 / entry.cols}% - 6px)`,
        '--chip-bg': color.bg,
        '--chip-border': color.border,
      }}
      title={`${timeLabel(entry.start)}–${endLabel} ${name} · ${entry.booking.resource_name || ''}${fill ? ` · ${fill}` : ''}`}
      onClick={(event) => {
        event.stopPropagation();
        onSelect(entry.booking);
      }}
      onDoubleClick={(event) => event.stopPropagation()}
    >
      <span className="bkcal-event-heading">
        <span className="bkcal-event-time">{timeLabel(entry.start)}–{endLabel}</span>
        <EventStatusBadge status={entry.booking.status} />
      </span>
      <span className="bkcal-event-name">{name}</span>
      {entry.booking.resource_name && (
        <span className="bkcal-event-meta">
          {entry.booking.resource_name}
          {fill && <span className={`bkcal-fill${fillFull ? ' is-full' : ''}`}>{fill}</span>}
        </span>
      )}
    </button>
  );
}

BookingCalendar.propTypes = {
  view: PropTypes.oneOf(['week', 'month']).isRequired,
  anchor: PropTypes.string.isRequired,
  bookings: PropTypes.arrayOf(PropTypes.object).isRequired,
  resources: PropTypes.arrayOf(PropTypes.object).isRequired,
  selectedId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  loading: PropTypes.bool,
  onViewChange: PropTypes.func.isRequired,
  onAnchorChange: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired,
  children: PropTypes.node,
};

MonthView.propTypes = {
  days: PropTypes.arrayOf(PropTypes.instanceOf(Date)).isRequired,
  anchor: PropTypes.string.isRequired,
  today: PropTypes.string.isRequired,
  bookings: PropTypes.arrayOf(PropTypes.object).isRequired,
  resources: PropTypes.arrayOf(PropTypes.object).isRequired,
  selectedId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  openDay: PropTypes.string,
  locale: PropTypes.string.isRequired,
  onOpenDay: PropTypes.func.isRequired,
  onSelect: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired,
  onOpenWeek: PropTypes.func.isRequired,
};

WeekView.propTypes = {
  days: PropTypes.arrayOf(PropTypes.instanceOf(Date)).isRequired,
  today: PropTypes.string.isRequired,
  now: PropTypes.instanceOf(Date).isRequired,
  bookings: PropTypes.arrayOf(PropTypes.object).isRequired,
  resources: PropTypes.arrayOf(PropTypes.object).isRequired,
  selectedId: PropTypes.oneOfType([PropTypes.string, PropTypes.number]),
  grid: PropTypes.shape({ start: PropTypes.number, end: PropTypes.number }),
  locale: PropTypes.string.isRequired,
  onSelect: PropTypes.func.isRequired,
  onCreate: PropTypes.func.isRequired,
};

EventChip.propTypes = {
  entry: PropTypes.object.isRequired,
  resources: PropTypes.arrayOf(PropTypes.object).isRequired,
  selected: PropTypes.bool,
  compact: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
};

EventStatusBadge.propTypes = {
  status: PropTypes.string,
};

EventBlock.propTypes = {
  entry: PropTypes.object.isRequired,
  resources: PropTypes.arrayOf(PropTypes.object).isRequired,
  windowStart: PropTypes.number.isRequired,
  selected: PropTypes.bool,
  onSelect: PropTypes.func.isRequired,
};

export default BookingCalendar;
