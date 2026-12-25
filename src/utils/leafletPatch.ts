import L from 'leaflet';

export function patchLeaflet() {
  if (typeof window === 'undefined' || !L || !L.DomUtil) return;
  
  // Add global window error handler for _leaflet_pos and _source to prevent unhandled crashes
  if (typeof window !== 'undefined' && !(window as any)._leafletPosErrorListenerAdded) {
    (window as any)._leafletPosErrorListenerAdded = true;
    window.addEventListener('error', (event) => {
      if (event && event.message && (
        event.message.includes('_leaflet_pos') ||
        event.message.includes('_source') ||
        event.message.includes('Cannot set properties of null')
      )) {
        event.preventDefault();
        event.stopPropagation();
      }
    }, true);
  }

  if ((L as any)._isPatched && (L.DomUtil as any)._isSafeWrapped) return;
  (L as any)._isPatched = true;
  (L.DomUtil as any)._isSafeWrapped = true;

  // 1. Safe DomUtil.getPosition
  L.DomUtil.getPosition = function (el: any) {
    if (!el || typeof el !== 'object') {
      return L.point(0, 0);
    }
    try {
      return el._leaflet_pos || L.point(0, 0);
    } catch (e) {
      return L.point(0, 0);
    }
  };

  // 2. Safe DomUtil.setPosition
  L.DomUtil.setPosition = function (el: any, point: any) {
    if (!el || typeof el !== 'object') return;
    try {
      el._leaflet_pos = point;
      if (L.Browser.any3d) {
        L.DomUtil.setTransform(el, point);
      } else {
        if (el.style) {
          el.style.left = point.x + 'px';
          el.style.top = point.y + 'px';
        }
      }
    } catch (e) {}
  };

  // 3. Safe DomUtil.setTransform
  if (L.DomUtil.setTransform) {
    const originalSetTransform = L.DomUtil.setTransform;
    L.DomUtil.setTransform = function (el: any, offset: any, scale: any) {
      if (!el || typeof el !== 'object' || !el.style) return;
      try {
        originalSetTransform.call(L.DomUtil, el, offset, scale);
      } catch (e) {}
    };
  }

  // 4. Safe DomUtil.getStyle
  if (L.DomUtil.getStyle) {
    const originalGetStyle = L.DomUtil.getStyle;
    L.DomUtil.getStyle = function (el: any, style: string) {
      if (!el || typeof el !== 'object') return '';
      try {
        return originalGetStyle.call(L.DomUtil, el, style);
      } catch (e) {
        return '';
      }
    };
  }

  // 5. Safe DomUtil.addClass / removeClass
  if (L.DomUtil.addClass) {
    const originalAddClass = L.DomUtil.addClass;
    L.DomUtil.addClass = function (el: any, name: string) {
      if (!el) return;
      try {
        originalAddClass.call(L.DomUtil, el, name);
      } catch (e) {}
    };
  }

  if (L.DomUtil.removeClass) {
    const originalRemoveClass = L.DomUtil.removeClass;
    L.DomUtil.removeClass = function (el: any, name: string) {
      if (!el) return;
      try {
        originalRemoveClass.call(L.DomUtil, el, name);
      } catch (e) {}
    };
  }

  // 6. Safe Marker _setPos
  if (L.Marker && L.Marker.prototype) {
    (L.Marker.prototype as any)._setPos = function (this: any, pos: any) {
      if (!pos) return;
      try {
        if (this._icon) {
          L.DomUtil.setPosition(this._icon, pos);
        }
        if (this._shadow) {
          L.DomUtil.setPosition(this._shadow, pos);
        }
        this._zIndex = pos.y + (this.options ? (this.options.zIndexOffset || 0) : 0);
        if (typeof this._resetZIndex === 'function') {
          this._resetZIndex();
        }
      } catch (e) {}
    };
  }

  // 7. Safe Map._getMapPanePos
  if (L.Map && L.Map.prototype) {
    const origMapPanePos = (L.Map.prototype as any)._getMapPanePos;
    if (origMapPanePos) {
      (L.Map.prototype as any)._getMapPanePos = function (this: any, ...args: any[]) {
        if (!this._mapPane) return L.point(0, 0);
        try {
          return origMapPanePos.apply(this, args) || L.point(0, 0);
        } catch (e) {
          return L.point(0, 0);
        }
      };
    }
  }

  // 8. Safe PosAnimation
  if (L.PosAnimation && L.PosAnimation.prototype) {
    const originalStep = (L.PosAnimation.prototype as any)._step;
    if (originalStep) {
      (L.PosAnimation.prototype as any)._step = function (this: any, ...args: any[]) {
        if (!this._el) return;
        try {
          return originalStep.apply(this, args);
        } catch (e) {}
      };
    }
    const originalRun = (L.PosAnimation.prototype as any).run;
    if (originalRun) {
      (L.PosAnimation.prototype as any).run = function (this: any, el: any, ...args: any[]) {
        if (!el) return;
        try {
          return originalRun.call(this, el, ...args);
        } catch (e) {}
      };
    }
  }

  // 9. Safe Popup & Tooltip _updatePosition
  if (L.Popup && L.Popup.prototype) {
    const originalPopupUpdatePos = (L.Popup.prototype as any)._updatePosition;
    if (originalPopupUpdatePos) {
      (L.Popup.prototype as any)._updatePosition = function (this: any, ...args: any[]) {
        if (!this._container || !this._map) return;
        if (this._source && !this._source._icon) return;
        try {
          return originalPopupUpdatePos.apply(this, args);
        } catch (e) {}
      };
    }
  }

  if (L.Tooltip && L.Tooltip.prototype) {
    const originalTooltipUpdatePos = (L.Tooltip.prototype as any)._updatePosition;
    if (originalTooltipUpdatePos) {
      (L.Tooltip.prototype as any)._updatePosition = function (this: any, ...args: any[]) {
        if (!this._container || !this._map) return;
        if (this._source && !this._source._icon) return;
        try {
          return originalTooltipUpdatePos.apply(this, args);
        } catch (e) {}
      };
    }
  }

  // 10. Safe Layer Popup & Tooltip handlers (_openTooltip, _moveTooltip, _openPopup, _movePopup)
  if (L.Layer && L.Layer.prototype) {
    const origOpenTooltip = (L.Layer.prototype as any)._openTooltip;
    if (origOpenTooltip) {
      (L.Layer.prototype as any)._openTooltip = function (this: any, e: any, ...args: any[]) {
        if (!this._tooltip || !this._map) return;
        try {
          return origOpenTooltip.call(this, e, ...args);
        } catch (err) {}
      };
    }

    const origMoveTooltip = (L.Layer.prototype as any)._moveTooltip;
    if (origMoveTooltip) {
      (L.Layer.prototype as any)._moveTooltip = function (this: any, e: any, ...args: any[]) {
        if (!this._tooltip || !this._map) return;
        try {
          return origMoveTooltip.call(this, e, ...args);
        } catch (err) {}
      };
    }

    const origCloseTooltip = (L.Layer.prototype as any)._closeTooltip;
    if (origCloseTooltip) {
      (L.Layer.prototype as any)._closeTooltip = function (this: any, ...args: any[]) {
        if (!this._tooltip) return;
        try {
          return origCloseTooltip.call(this, ...args);
        } catch (err) {}
      };
    }

    const origOpenPopup = (L.Layer.prototype as any)._openPopup;
    if (origOpenPopup) {
      (L.Layer.prototype as any)._openPopup = function (this: any, e: any, ...args: any[]) {
        if (!this._popup || !this._map) return;
        try {
          return origOpenPopup.call(this, e, ...args);
        } catch (err) {}
      };
    }

    const origMovePopup = (L.Layer.prototype as any)._movePopup;
    if (origMovePopup) {
      (L.Layer.prototype as any)._movePopup = function (this: any, e: any, ...args: any[]) {
        if (!this._popup || !this._map) return;
        try {
          return origMovePopup.call(this, e, ...args);
        } catch (err) {}
      };
    }

    const origClosePopup = (L.Layer.prototype as any)._closePopup;
    if (origClosePopup) {
      (L.Layer.prototype as any)._closePopup = function (this: any, ...args: any[]) {
        if (!this._popup) return;
        try {
          return origClosePopup.call(this, ...args);
        } catch (err) {}
      };
    }

    // 11. Safe _addFocusListenersOnLayer to prevent crashes setting _source on null
    const origAddFocusListenersOnLayer = (L.Layer.prototype as any)._addFocusListenersOnLayer;
    if (origAddFocusListenersOnLayer) {
      (L.Layer.prototype as any)._addFocusListenersOnLayer = function (this: any, layer: any, ...args: any[]) {
        if (!layer) return;
        const el = typeof layer.getElement === 'function' && layer.getElement();
        if (el) {
          try {
            L.DomEvent.on(el, 'focus', () => {
              if (this._tooltip) {
                this._tooltip._source = layer;
                this.openTooltip();
              }
            }, this);
            L.DomEvent.on(el, 'blur', () => {
              if (this._tooltip) {
                this.closeTooltip();
              }
            }, this);
          } catch (e) {
            // Fallback to original if DomEvent.on fails for any reason
            try {
              return origAddFocusListenersOnLayer.call(this, layer, ...args);
            } catch (err) {}
          }
        }
      };
    }
  }
}

patchLeaflet();

