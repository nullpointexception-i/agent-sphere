import {
  CloseOutlined,
  ReloadOutlined,
  RotateRightOutlined,
  ZoomInOutlined,
  ZoomOutOutlined,
} from '@ant-design/icons';
import { useIntl } from '@umijs/max';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  DESKTOP_OVERLAY_SOURCE,
  setDesktopOverlayOcclusion,
} from '@/utils/desktopOverlay';

interface ImageLightboxProps {
  open: boolean;
  src?: string;
  alt?: string;
  onClose: () => void;
}

const LIGHTBOX_SCALE = {
  MIN: 0.5,
  MAX: 4,
  STEP: 0.25,
  DOUBLE_CLICK: 2,
} as const;

const LIGHTBOX_ROTATION_STEP = 90;

export function ImageLightbox({ open, src, alt, onClose }: ImageLightboxProps) {
  const intl = useIntl();
  const [scale, setScale] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const dragRef = useRef<{
    pointerId: number;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  } | null>(null);

  const reset = useCallback(() => {
    setScale(1);
    setRotation(0);
    setOffset({ x: 0, y: 0 });
  }, []);

  const adjustScale = useCallback((delta: number) => {
    setScale((current) =>
      Math.min(
        LIGHTBOX_SCALE.MAX,
        Math.max(LIGHTBOX_SCALE.MIN, Number((current + delta).toFixed(2))),
      ),
    );
  }, []);

  const overlayActive = open && Boolean(src);

  useEffect(() => {
    if (!open) return;
    reset();
  }, [open, src, reset]);

  useEffect(() => {
    if (!overlayActive) return;
    setDesktopOverlayOcclusion(DESKTOP_OVERLAY_SOURCE.IMAGE_LIGHTBOX, true);
    return () => {
      setDesktopOverlayOcclusion(DESKTOP_OVERLAY_SOURCE.IMAGE_LIGHTBOX, false);
    };
  }, [overlayActive]);

  useEffect(() => {
    if (!open || typeof document === 'undefined') return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        onClose();
      } else if (event.key === '+' || event.key === '=') {
        event.preventDefault();
        adjustScale(LIGHTBOX_SCALE.STEP);
      } else if (event.key === '-') {
        event.preventDefault();
        adjustScale(-LIGHTBOX_SCALE.STEP);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose, adjustScale]);

  if (!open || !src || typeof document === 'undefined') return null;

  const label = alt || intl.formatMessage({ id: 'chat.imageViewer' });
  const canPan = scale > 1;

  return createPortal(
    <div
      className="image-lightbox"
      role="dialog"
      aria-modal="true"
      aria-label={label}
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) onClose();
      }}
    >
      <div
        className="image-lightbox-toolbar"
        onMouseDown={(event) => event.stopPropagation()}
      >
        <button
          type="button"
          className="image-lightbox-btn"
          disabled={scale <= LIGHTBOX_SCALE.MIN}
          title={intl.formatMessage({ id: 'chat.zoomOut' })}
          aria-label={intl.formatMessage({ id: 'chat.zoomOut' })}
          onClick={() => adjustScale(-LIGHTBOX_SCALE.STEP)}
        >
          <ZoomOutOutlined />
        </button>
        <span className="image-lightbox-scale">{Math.round(scale * 100)}%</span>
        <button
          type="button"
          className="image-lightbox-btn"
          disabled={scale >= LIGHTBOX_SCALE.MAX}
          title={intl.formatMessage({ id: 'chat.zoomIn' })}
          aria-label={intl.formatMessage({ id: 'chat.zoomIn' })}
          onClick={() => adjustScale(LIGHTBOX_SCALE.STEP)}
        >
          <ZoomInOutlined />
        </button>
        <span className="image-lightbox-divider" />
        <button
          type="button"
          className="image-lightbox-btn"
          title={intl.formatMessage({ id: 'chat.rotateImage' })}
          aria-label={intl.formatMessage({ id: 'chat.rotateImage' })}
          onClick={() =>
            setRotation((current) => current + LIGHTBOX_ROTATION_STEP)
          }
        >
          <RotateRightOutlined />
        </button>
        <button
          type="button"
          className="image-lightbox-btn"
          title={intl.formatMessage({ id: 'chat.zoomReset' })}
          aria-label={intl.formatMessage({ id: 'chat.zoomReset' })}
          onClick={reset}
        >
          <ReloadOutlined />
        </button>
      </div>
      <button
        type="button"
        className="image-lightbox-close"
        title={intl.formatMessage({ id: 'common.close' })}
        aria-label={intl.formatMessage({ id: 'common.close' })}
        onClick={onClose}
      >
        <CloseOutlined />
      </button>
      <div
        className={`image-lightbox-stage ${canPan ? 'can-pan' : ''} ${
          dragging ? 'is-dragging' : ''
        }`}
        onMouseDown={(event) => {
          if (event.target === event.currentTarget) onClose();
        }}
        onDoubleClick={() => {
          setScale((current) =>
            current > 1 ? 1 : LIGHTBOX_SCALE.DOUBLE_CLICK,
          );
          setOffset({ x: 0, y: 0 });
        }}
        onPointerDown={(event) => {
          if (!canPan || event.button !== 0) return;
          event.currentTarget.setPointerCapture(event.pointerId);
          dragRef.current = {
            pointerId: event.pointerId,
            startX: event.clientX,
            startY: event.clientY,
            originX: offset.x,
            originY: offset.y,
          };
          setDragging(true);
        }}
        onPointerMove={(event) => {
          const drag = dragRef.current;
          if (!drag || drag.pointerId !== event.pointerId) return;
          setOffset({
            x: drag.originX + event.clientX - drag.startX,
            y: drag.originY + event.clientY - drag.startY,
          });
        }}
        onPointerUp={(event) => {
          if (dragRef.current?.pointerId !== event.pointerId) return;
          dragRef.current = null;
          setDragging(false);
        }}
        onPointerCancel={() => {
          dragRef.current = null;
          setDragging(false);
        }}
      >
        <img
          className="image-lightbox-img"
          src={src}
          alt={label}
          draggable={false}
          style={{
            transform: `translate3d(${offset.x}px, ${offset.y}px, 0) scale(${scale}) rotate(${rotation}deg)`,
          }}
          onMouseDown={(event) => event.stopPropagation()}
          onClick={(event) => event.stopPropagation()}
        />
      </div>
    </div>,
    document.body,
  );
}
