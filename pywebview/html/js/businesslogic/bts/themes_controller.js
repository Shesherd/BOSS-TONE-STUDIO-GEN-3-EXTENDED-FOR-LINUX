//
//  themes_controller.js — Theme & UI enhancement toggles
//

const THEMES_STORAGE_KEY = 'boss_themes_settings';
const THEMES_SETTINGS_FILE = 'themes_settings.json';

var themesMemoryStore = {};

function themesGetStoragePath() {
  try {
    if (typeof $native !== 'undefined' && $native && $native.fs && $native.fs.path) {
      return $native.fs.path('library') + THEMES_SETTINGS_FILE;
    }
  } catch(e) {}
  return null;
}

function themesLoadSettings() {
  var saved;
  var path = themesGetStoragePath();
  if (path) {
    try {
      var content = $native.fs.readString(path);
      if (content) {
        saved = JSON.parse(content);
      }
    } catch(e) {}
  }
  if (!saved) {
    try {
      saved = JSON.parse(localStorage.getItem(THEMES_STORAGE_KEY));
    } catch(e) {}
  }
  if (!saved) {
    saved = themesMemoryStore;
  }
  return saved || {};
}

function themesSaveSettings(settings) {
  themesMemoryStore = settings;
  var path = themesGetStoragePath();
  if (path) {
    try {
      $native.fs.writeString(path, JSON.stringify(settings));
      return;
    } catch(e) {}
  }
  try {
    localStorage.setItem(THEMES_STORAGE_KEY, JSON.stringify(settings));
  } catch(e) {}
}

const THEME_NAMES = ['default', 'classic', 'midnight', 'emerald', 'amber'];

const THEME_TOGGLES = {
  'themes-glow-toggle':           { className: 'theme-no-glow',          defaultOn: true },
  'themes-anim-toggle':           { className: 'theme-no-anim',          defaultOn: true },
  'themes-glass-toggle':           { className: 'theme-no-glass',         defaultOn: true },
  'themes-header-gradient-toggle': { className: 'theme-no-header-grad',   defaultOn: true },
  'themes-shimmer-toggle':         { className: 'theme-no-shimmer',       defaultOn: true },
};

function themesApplyTheme(name) {
  $('html').removeClass('theme-default theme-classic theme-midnight theme-emerald theme-amber');
  $('html').addClass('theme-' + name);
}

function themesApplyAll() {
  var settings = themesLoadSettings();

  var theme = settings.theme || 'default';
  themesApplyTheme(theme);

  var themeIdx = THEME_NAMES.indexOf(theme);
  if (themeIdx < 0) themeIdx = 0;
  var $themeSelect = $('#themes-select');
  if ($themeSelect.length) {
    $themeSelect.val(String(themeIdx));
    $themeSelect.find('input').prop('checked', false);
    $themeSelect.find('input').eq(themeIdx).prop('checked', true);
    $themeSelect.find('label').removeAttr('checked');
    $themeSelect.find('label').eq(themeIdx).attr('checked', '');
  }

  Object.keys(THEME_TOGGLES).forEach(function(id) {
    var cfg = THEME_TOGGLES[id];
    var on = settings.hasOwnProperty(id) ? settings[id] : cfg.defaultOn;
    var $toggle = $('#' + id);
    if ($toggle.length) {
      $toggle.val(on ? 1 : 0);
      $toggle.children('p').hide();
      $toggle.children('p').eq(on ? 1 : 0).show();
    }
    $('html').toggleClass(cfg.className, !on);
  });
}

$(function() {
  themesApplyAll();

  $('#app-container').on('elf-change', '#themes-select', function(e, v) {
    var idx = parseInt(v);
    if (isNaN(idx) || idx < 0 || idx >= THEME_NAMES.length) return;
    var theme = THEME_NAMES[idx];
    var settings = themesLoadSettings();
    settings.theme = theme;
    themesSaveSettings(settings);
    themesApplyTheme(theme);
  });

  $('#app-container').on('elf-change', '.elf-toggle-button-control', function(e, v) {
    var id = $(this).attr('id');
    var cfg = THEME_TOGGLES[id];
    if (!cfg) return;

    var settings = themesLoadSettings();
    settings[id] = v === 1;
    themesSaveSettings(settings);

    $('html').toggleClass(cfg.className, v !== 1);
  });

  var $sysCloseBtn = $('<div id="system-close-btn" class="elf-popup" popup="--close" style="position: absolute; right: 16px; bottom: 5px; width: 120px; height: 22px; color: rgb(255, 255, 255); font-size: 12px; text-align: center; cursor: pointer; background: rgb(60, 60, 60); border: 1px solid rgb(255, 255, 255); line-height: 22px; z-index: 999;">CLOSE</div>');
  $('#system-dialog').append($sysCloseBtn);

  $('#app-container').on('click', '#system-close-btn', function(e) {
    e.stopPropagation();
    e.preventDefault();
    popup_close('system-dialog');
  });
});
