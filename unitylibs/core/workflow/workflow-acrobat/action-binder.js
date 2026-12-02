/* eslint-disable max-len */
/* eslint-disable max-classes-per-file */
/* eslint-disable no-await-in-loop */
/* eslint-disable class-methods-use-this */
/* eslint-disable no-restricted-syntax */

import {
  unityConfig,
  getUnityLibs,
  getConfig,
  priorityLoad,
  isGuestUser,
  getApiCallOptions,
  getMatchedDomain,
} from '../../../scripts/utils.js';
import NetworkUtils from '../../../utils/NetworkUtils.js';

const DOS_SPECIAL_NAMES = new Set([
  'CON', 'PRN', 'AUX', 'NUL', 'COM0', 'COM1', 'COM2', 'COM3', 'COM4', 'COM5', 'COM6',
  'COM7', 'COM8', 'COM9', 'LPT0', 'LPT1', 'LPT2', 'LPT3', 'LPT4', 'LPT5', 'LPT6',
  'LPT7', 'LPT8', 'LPT9',
]);

// eslint-disable-next-line no-control-regex
const INVALID_CHARS_REGEX = /[\x00-\x1F\\/:"*?<>|]/g;
const ENDING_SPACE_PERIOD_REGEX = /[ .]+$/;
const STARTING_SPACE_PERIOD_REGEX = /^[ .]+/;

export default class ActionBinder {
  static SINGLE_FILE_ERROR_MESSAGES = {
    UNSUPPORTED_TYPE: 'validation_error_unsupported_type',
    EMPTY_FILE: 'validation_error_empty_file',
    FILE_TOO_LARGE: 'validation_error_file_too_large',
    SAME_FILE_TYPE: 'validation_error_file_same_type',
    OVER_MAX_PAGE_COUNT: 'upload_validation_error_max_page_count',
    UNDER_MIN_PAGE_COUNT: 'upload_validation_error_min_page_count',
    PASSWORD_PROTECTED: 'validation_error_password_protected',
    ACROFORM_NOT_SUPPORTED: 'validation_error_acroform_not_supported',
    SCANNED_DOCUMENT: 'validation_error_scanned_document',
  };

  static MULTI_FILE_ERROR_MESSAGES = {
    UNSUPPORTED_TYPE: 'validation_error_unsupported_type_multi',
    EMPTY_FILE: 'validation_error_empty_file_multi',
    FILE_TOO_LARGE: 'validation_error_file_too_large_multi',
    SAME_FILE_TYPE: 'validation_error_file_same_type_multi',
    OVER_MAX_PAGE_COUNT: 'upload_validation_error_max_page_count_multi',
    PASSWORD_PROTECTED: 'validation_error_password_protected_multi',
    ACROFORM_NOT_SUPPORTED: 'validation_error_acroform_not_supported_multi',
    SCANNED_DOCUMENT: 'validation_error_scanned_document_multi',
  };

  static LIMITS_MAP = {
    fillsign: ['single', 'page-limit-100'],
    'compress-pdf': ['hybrid', 'allowed-filetypes-all', 'max-filesize-2-gb'],
    'add-comment': ['single'],
    'number-pages': ['single'],
    'split-pdf': ['single', 'max-filesize-1-gb', 'split-pdf-page-limits', 'signedInallowedFileTypes'],
    'crop-pages': ['single'],
    'delete-pages': ['single', 'page-limit-500'],
    'insert-pdf': ['single', 'page-limit-500'],
    'extract-pages': ['single', 'page-limit-500'],
    'reorder-pages': ['single', 'page-limit-500'],
    sendforsignature: ['single', 'max-filesize-5-mb', 'page-limit-25'],
    'pdf-to-word': ['hybrid', 'allowed-filetypes-pdf-only', 'max-filesize-250-mb'],
    'pdf-to-excel': ['hybrid', 'allowed-filetypes-pdf-only', 'max-filesize-100-mb'],
    'pdf-to-ppt': ['hybrid', 'allowed-filetypes-pdf-only', 'max-filesize-250-mb'],
    'pdf-to-image': ['hybrid', 'allowed-filetypes-pdf-only', 'max-filesize-100-mb'],
    'pdf-to-png': ['hybrid', 'allowed-filetypes-pdf-only', 'max-filesize-100-mb'],
    createpdf: ['hybrid', 'allowed-filetypes-all', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'word-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'excel-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'ppt-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'jpg-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'png-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'combine-pdf': ['hybrid', 'page-limit-500', 'allowed-filetypes-all', 'max-filesize-100-mb', 'max-numfiles-100'],
    'rotate-pages': ['hybrid', 'page-limit-500', 'allowed-filetypes-pdf-only', 'max-filesize-100-mb', 'max-numfiles-100'],
    'protect-pdf': ['single'],
    'ocr-pdf': ['hybrid', 'allowed-filetypes-pdf-word-excel-ppt-img-txt', 'page-limit-100', 'max-filesize-100-mb'],
    'chat-pdf': ['hybrid', 'allowed-filetypes-pdf-word-ppt-txt', 'page-limit-600', 'max-numfiles-10', 'max-filesize-100-mb'],
    'chat-pdf-student': ['hybrid', 'allowed-filetypes-pdf-word-ppt-txt', 'page-limit-600', 'max-numfiles-10', 'max-filesize-100-mb'],
    'summarize-pdf': ['single', 'allowed-filetypes-pdf-word-ppt-txt', 'page-limit-600', 'max-filesize-100-mb'],
    'pdf-ai': ['hybrid', 'allowed-filetypes-pdf-word-ppt-txt', 'page-limit-600', 'max-numfiles-10', 'max-filesize-100-mb'],
    'heic-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb', 'max-numfiles-100'],
    'image-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'bmp-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'gif-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'tiff-to-pdf': ['hybrid', 'allowed-filetypes-no-adobe-design', 'allowed-filetypes-heic', 'max-filesize-100-mb'],
    'indd-to-pdf': ['hybrid', 'allowed-filetypes-indd-only', 'max-filesize-100-mb'],
    'psd-to-pdf': ['hybrid', 'allowed-filetypes-psd-only', 'max-filesize-100-mb'],
    'ai-to-pdf': ['hybrid', 'allowed-filetypes-ai-only', 'max-filesize-100-mb'],
    'quiz-maker': ['hybrid', 'allowed-filetypes-study-spaces', 'page-limit-600', 'max-numfiles-100', 'max-filesize-100-mb'],
    'flashcard-maker': ['hybrid', 'allowed-filetypes-study-spaces', 'page-limit-600', 'max-numfiles-100', 'max-filesize-100-mb'],
    'mindmap-maker': ['hybrid', 'allowed-filetypes-study-spaces', 'page-limit-600', 'max-numfiles-100', 'max-filesize-100-mb'],
    'cheat-sheet': ['hybrid', 'allowed-filetypes-study-spaces', 'page-limit-600', 'max-numfiles-100', 'max-filesize-100-mb'],
    'resume-builder': ['single', 'allowed-filetypes-resume', 'page-limit-10', 'max-filesize-20-mb'],
    'gen-presentation-v2': ['single', 'allowed-filetypes-pdf-only', 'page-limit-600', 'max-filesize-100-mb'],
    'interactive-report': ['single', 'allowed-filetypes-pdf-only', 'page-limit-600', 'max-filesize-100-mb'],
    stylize: ['single', 'allowed-filetypes-pdf-only', 'page-limit-15', 'max-filesize-100-mb'],
  };

  static ERROR_MAP = {
    error_generic: -1,
    pre_upload_error_loading_verb_limits: -50,
    pre_upload_error_empty_verb_limits: -51,
    pre_upload_error_renaming_file: -52,
    pre_upload_error_fetch_redirect_url: -53,
    pre_upload_error_fetching_access_token: -54,
    pre_upload_error_create_asset: -55,
    pre_upload_error_missing_verb_config: -56,
    pre_upload_error_transition_screen: -57,
    pre_upload_error_direct_upload: -58,
    pre_upload_error_resume_fork: -59,
    validation_error_validate_files: -100,
    validation_error_unsupported_type: -101,
    validation_error_empty_file: -102,
    validation_error_file_too_large: -103,
    validation_error_only_accept_one_file: -104,
    validation_error_file_same_type: -105,
    validation_error_password_protected: -106,
    validation_error_acroform_not_supported: -107,
    validation_error_scanned_document: -108,
    validation_error_unsupported_type_multi: -200,
    validation_error_empty_file_multi: -201,
    validation_error_file_too_large_multi: -202,
    validation_error_multiple_invalid_files: -203,
    validation_error_max_num_files: -204,
    validation_error_password_protected_multi: -205,
    validation_error_file_same_type_multi: -206,
    validation_error_acroform_not_supported_multi: -207,
    validation_error_scanned_document_multi: -208,
    upload_validation_error_max_page_count: -300,
    upload_validation_error_min_page_count: -301,
    upload_validation_error_max_page_count_multi: -303,
    upload_validation_error_duplicate_asset: -304,
    upload_error_max_quota_exceeded: -400,
    upload_error_no_storage_provision: -401,
    upload_error_chunk_upload: -402,
    upload_error_finalize_asset: -403,
    upload_error_redirect_to_app: -500,
    upload_warn_chunk_upload: -600,
    upload_warn_chunk_upload_exception: -601,
    pre_upload_warn_renamed_invalid_file_name: -602,
    upload_warn_delete_asset: -603,
    validation_warn_validate_files: -604,
    warn_fetch_experiment: -605,
    warn_update_no_progress_bar: -606,
  };

  static NEW_TO_OLD_ERROR_KEY_MAP = {
    error_generic: 'verb_upload_error_generic',
    pre_upload_error_loading_verb_limits: 'verb_upload_error_loading_verb_limits',
    pre_upload_error_empty_verb_limits: 'verb_upload_error_empty_verb_limits',
    pre_upload_error_renaming_file: 'verb_upload_error_renaming_file',
    pre_upload_error_fetch_redirect_url: 'verb_upload_error_fetch_redirect_url',
    validation_error_validate_files: 'verb_upload_error_validate_files',
    validation_error_unsupported_type: 'verb_upload_error_unsupported_type',
    validation_error_empty_file: 'verb_upload_error_empty_file',
    validation_error_file_too_large: 'verb_upload_error_file_too_large',
    validation_error_only_accept_one_file: 'verb_upload_error_only_accept_one_file',
    validation_error_file_same_type: 'verb_upload_error_file_same_type',
    validation_error_password_protected: 'verb_upload_error_password_protected',
    validation_error_password_protected_multi: 'verb_upload_error_password_protected_multi',
    validation_error_acroform_not_supported: 'verb_upload_error_acroform_not_supported',
    validation_error_acroform_not_supported_multi: 'verb_upload_error_acroform_not_supported_multi',
    validation_error_scanned_document: 'verb_upload_error_scanned_document',
    validation_error_scanned_document_multi: 'verb_upload_error_scanned_document_multi',
    validation_error_unsupported_type_multi: 'verb_upload_error_unsupported_type_multi',
    validation_error_empty_file_multi: 'verb_upload_error_empty_file_multi',
    validation_error_file_too_large_multi: 'verb_upload_error_file_too_large_multi',
    validation_error_multiple_invalid_files: 'verb_upload_error_multiple_invalid_files',
    validation_error_max_num_files: 'verb_upload_error_max_num_files',
    validation_error_file_same_type_multi: 'verb_upload_error_file_same_type_multi',
    upload_validation_error_max_page_count: 'verb_upload_error_max_page_count',
    upload_validation_error_min_page_count: 'verb_upload_error_min_page_count',
    upload_validation_error_max_page_count_multi: 'verb_upload_error_max_page_count_multi',
    upload_validation_error_duplicate_asset: 'verb_upload_error_duplicate_asset',
    upload_error_max_quota_exceeded: 'verb_upload_error_max_quota_exceeded',
    upload_error_no_storage_provision: 'verb_upload_error_no_storage_provision',
    upload_error_chunk_upload: 'verb_upload_error_chunk_upload',
    upload_error_finalize_asset: 'verb_upload_error_finalize_asset',
    upload_error_redirect_to_app: 'verb_upload_error_redirect_to_app',
    upload_warn_chunk_upload: 'verb_upload_warn_chunk_upload',
    pre_upload_warn_renamed_invalid_file_name: 'verb_warn_renamed_invalid_file_name',
    warn_delete_asset: 'verb_upload_warn_delete_asset',
    warn_fetch_experiment: 'verb_warn_fetch_experiment',
  };

  constructor(unityEl, workflowCfg, wfblock, canvasArea, actionMap = {}) {
    this.unityEl = unityEl;
    this.workflowCfg = workflowCfg;
    this.isUploading = false;
    this.block = wfblock;
    this.canvasArea = canvasArea;
    this.actionMap = actionMap;
    this.limits = {};
    this.limitsPromise = null;
    this.assetsWarmed = false;
    this.operations = [];
    this.acrobatApiConfig = null;
    this.networkUtils = new NetworkUtils();
    this.uploadHandler = null;
    this.splashScreenEl = null;
    this.transitionScreen = null;
    this.promiseStack = [];
    this.signedOut = undefined;
    this.tokenError = null;
    this.redirectUrl = '';
    this.filesData = {};
    this.errorData = {};
    this.redirectWithoutUpload = false;
    this.resumeForkChoice = null;
    this.cancelResumeFork = null;
    this.resumeForkUploadActive = false;
    this.LOADER_LIMIT = 95;
    this.MULTI_FILE = false;
    this.initActionListeners = this.initActionListeners.bind(this);
    this.abortController = new AbortController();
    this.uploadTimestamp = null;
    this.showInfoToast = false;
    this.multiFileValidationFailure = false;
    this.initializationPromise = this.initialize();
    this.experimentData = null;
    this.experimentViaPageConfig = false;
    this.pageConfigLocation = null;
    this.pageConfigFetched = false;
    this.pageConfigPromise = null;
    this.pageConfigReady = new Promise((resolve) => { this.resolvePageConfigReady = resolve; });
  }

  applyApiConfig() {
    this.acrobatApiConfig = this.getAcrobatApiConfig();
    if (this.resolvePageConfigReady) {
      this.resolvePageConfigReady();
      this.resolvePageConfigReady = null;
    }
  }

  async initialize() {
    await this.isSignedOut();
    await this.applySignedInSettings();
  }

  async isSignedOut() {
    const result = await isGuestUser();
    if (result.error) {
      this.tokenError = result.error;
      return;
    }
    this.tokenError = null;
    this.signedOut = result.isGuest ?? undefined;
  }

  setIsUploading(isUploading) {
    this.isUploading = isUploading;
  }

  getAbortSignal() {
    return this.abortController.signal;
  }

  acrobatSignedInSettings() {
    if (this.limits.signedInallowedFileTypes && !this.signedOut) this.limits.allowedFileTypes.push(...this.limits.signedInallowedFileTypes);
  }

  async applySignedInSettings() {
    if (this.signedOut === undefined) return;
    if (this.block.classList.contains('signed-in')) {
      if (!this.signedOut) {
        this.acrobatSignedInSettings();
        return;
      }
    }
    window.addEventListener('IMS:Ready', () => {
      this.acrobatSignedInSettings();
    });
  }

  getAcrobatApiConfig() {
    const base = this.pageConfigLocation ? `${this.pageConfigLocation}/api/v1` : unityConfig.apiEndPoint;
    unityConfig.acrobatEndpoint = {
      createAsset: `${base}/asset`,
      finalizeAsset: `${base}/asset/finalize`,
      getMetadata: `${base}/asset/metadata`,
      directUpload: `${base}/asset/upload`,
    };
    unityConfig.connectorApiEndPoint = `${base}/asset/connector`;
    return unityConfig;
  }

  getAdditionalHeaders() {
    const verb = this.MULTI_FILE ? `${this.workflowCfg.enabledFeatures[0]}MFU` : this.workflowCfg.enabledFeatures[0];
    return {
      'x-unity-dc-verb': verb,
      'x-unity-product': this.workflowCfg.productName,
      'x-unity-action': verb,
    };
  }

  async handlePreloads() {
    const parr = [];
    if (this.workflowCfg.targetCfg.showSplashScreen) {
      parr.push(
        `${getUnityLibs()}/core/styles/splash-screen.css`,
      );
    }
    await priorityLoad(parr);
  }

  async ensurePageConfig() {
    if (this.pageConfigFetched) return;
    this.pageConfigFetched = true;
    const verb = this.workflowCfg.enabledFeatures[0];
    const isRetry = !!this.pageConfigLocation;
    let pageConfig;
    try {
      const { fetchPageConfig } = await import('../../../scripts/utils.js');
      const { default: getExperimentData } = await import('../../../utils/experiment-provider.js');
      pageConfig = await fetchPageConfig({ product: 'acrobat', verb });
      this.pageConfigLocation = pageConfig.location;
      this.applyApiConfig();
      if (pageConfig.config?.target?.enabled) {
        this.experimentData = await getExperimentData(pageConfig.config.target.decisionScopes);
        this.experimentViaPageConfig = true;
      } else if (!this.experimentData && this.workflowCfg.targetCfg?.experimentationOn?.includes(verb)) {
        const { getDecisionScopesForVerb } = await import('../../../utils/experiment-provider.js');
        const decisionScopes = await getDecisionScopesForVerb(verb);
        this.experimentData = await getExperimentData(decisionScopes);
      }
    } catch (error) {
      if (isRetry) {
        await this.dispatchErrorToast('warn_fetch_experiment', null, error.message, true, true, {
          code: 'warn_fetch_experiment',
          desc: error.message,
        });
      }
      this.pageConfigFetched = false;
      this.pageConfigPromise = null;
    }
    this.applyApiConfig();
  }

  async dispatchErrorToast(errorType, status, info = null, lanaOnly = false, showError = true, errorMetaData = {}) {
    if (!showError) return;
    const errorMessage = errorType in this.workflowCfg.errors
      ? this.workflowCfg.errors[errorType]
      : await (async () => {
        const getError = (await import('../../../scripts/errors.js')).default;
        const oldKey = ActionBinder.NEW_TO_OLD_ERROR_KEY_MAP[errorType] || errorType;
        return getError(this.workflowCfg.enabledFeatures[0], oldKey);
      })();
    const message = lanaOnly ? '' : errorMessage || 'Unable to process the request';
    const sendToSplunk = this.workflowCfg.targetCfg.sendSplunkAnalytics;
    this.block.dispatchEvent(new CustomEvent(
      unityConfig.errorToastEvent,
      {
        detail: {
          code: errorType,
          message: `${message}`,
          status,
          info: `Upload Type: ${this.MULTI_FILE ? 'multi' : 'single'}; ${info}`,
          accountType: this.signedOut ? 'guest' : 'signed-in',
          metaData: this.filesData,
          errorData: {
            code: ActionBinder.ERROR_MAP[errorMetaData.code || errorType] || -1,
            subCode: ActionBinder.ERROR_MAP[errorMetaData.subCode] || errorMetaData.subCode || status,
            desc: errorMetaData.desc || message || info || undefined,
          },
          sendToSplunk,
        },
      },
    ));
  }

  async dispatchAnalyticsEvent(eventName, data = null) {
    const sendToSplunk = this.workflowCfg.targetCfg.sendSplunkAnalytics;
    const detail = { event: eventName, ...(data && { data }), sendToSplunk };
    this.block.dispatchEvent(new CustomEvent(unityConfig.trackAnalyticsEvent, { detail }));
  }

  isMixedFileTypes(files) {
    const fileTypes = new Set(files.map((file) => file.type));
    return fileTypes.size > 1 ? 'mixed' : files[0].type;
  }

  async sanitizeFileName(rawFileName) {
    try {
      const MAX_FILE_NAME_LENGTH = 255;
      let fileName = rawFileName;
      if (!fileName || fileName === '.' || fileName === '..') {
        return '---';
      }
      const { getExtension, removeExtension } = await import('../../../utils/FileUtils.js');
      let ext = getExtension(fileName);
      const nameWithoutExtension = removeExtension(fileName);
      ext = ext.length > 0 ? `.${ext}` : '';
      fileName = DOS_SPECIAL_NAMES.has(nameWithoutExtension.toUpperCase())
        ? `---${ext}`
        : nameWithoutExtension + ext;
      if (fileName.length > MAX_FILE_NAME_LENGTH) {
        const trimToLen = MAX_FILE_NAME_LENGTH - ext.length;
        fileName = trimToLen > 0 ? fileName.substring(0, trimToLen) + ext : fileName.substring(0, MAX_FILE_NAME_LENGTH);
      }
      fileName = fileName
        .replace(ENDING_SPACE_PERIOD_REGEX, '-')
        .replace(STARTING_SPACE_PERIOD_REGEX, '-')
        .replace(INVALID_CHARS_REGEX, '-');
      if (rawFileName !== fileName) {
        await this.dispatchErrorToast('pre_upload_warn_renamed_invalid_file_name', null, `Renamed ${rawFileName} to ${fileName}`, true);
      }
      return fileName;
    } catch (error) {
      await this.dispatchErrorToast('error_generic', 500, `Error renaming file: ${rawFileName}`, false, true, {
        code: 'pre_upload_error_renaming_file',
        subCode: error.name,
        desc: error.message,
      });
      return '---';
    }
  }

  isSameFileType(verb, fileType) {
    const verbToFileTypeMap = {
      'pdf-to-word': ['application/vnd.openxmlformats-officedocument.wordprocessingml.document', 'application/msword', 'application/rtf'],
      'pdf-to-excel': ['application/vnd.ms-excel', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'],
      'pdf-to-ppt': ['application/vnd.ms-powerpoint', 'application/vnd.openxmlformats-officedocument.presentationml.presentation'],
      'pdf-to-image': ['image/jpeg', 'image/png', 'image/tiff'],
      'pdf-to-png': ['image/jpeg', 'image/png', 'image/tiff'],
    };
    return verbToFileTypeMap[verb]?.includes(fileType) || false;
  }

  convertToSingleFileErrorMessage(multiFileErrorMessage) {
    return multiFileErrorMessage.endsWith('_multi')
      ? multiFileErrorMessage.slice(0, -6)
      : multiFileErrorMessage;
  }

  async validateFiles(files) {
    const errorMessages = files.length === 1
      ? ActionBinder.SINGLE_FILE_ERROR_MESSAGES
      : ActionBinder.MULTI_FILE_ERROR_MESSAGES;
    let allFilesFailed = true;
    const errorTypes = new Set();
    const validFiles = [];

    if (this.limits.maxNumFiles && files.length > this.limits.maxNumFiles) {
      await this.dispatchErrorToast('validation_error_max_num_files', null, `Maximum ${this.limits.maxNumFiles} files allowed`, false, true, {
        code: 'validation_error_validate_files',
        subCode: 'validation_error_max_num_files',
      });
      return { isValid: false, validFiles };
    }

    for (const file of files) {
      let fail = false;
      const { getExtension } = await import('../../../utils/FileUtils.js');
      const typeCheckFail = this.limits.allowedFileTypes.includes('image/heic')
        ? getExtension(file.name).toLowerCase() !== 'heic' && !this.limits.allowedFileTypes.includes(file.type)
        : !this.limits.allowedFileTypes.includes(file.type);
      if (typeCheckFail) {
        let errorMessage = errorMessages.UNSUPPORTED_TYPE;
        if (this.isSameFileType(this.workflowCfg.enabledFeatures[0], file.type)) errorMessage = errorMessages.SAME_FILE_TYPE;
        if (this.MULTI_FILE) {
          await this.dispatchErrorToast('validation_warn_validate_files', null, `File type: ${file.type}`, true, true, { code: 'validation_warn_validate_files', subCode: errorMessage });
          this.multiFileValidationFailure = true;
        } else await this.dispatchErrorToast(errorMessage, null, null, false, true, { code: 'validation_error_validate_files', subCode: errorMessage });
        fail = true;
        errorTypes.add(errorMessage);
      }
      if (!file.size) {
        if (this.MULTI_FILE) {
          await this.dispatchErrorToast('validation_warn_validate_files', null, 'Empty file', true, true, { code: 'validation_warn_validate_files', subCode: errorMessages.EMPTY_FILE });
          this.multiFileValidationFailure = true;
        } else await this.dispatchErrorToast(errorMessages.EMPTY_FILE, null, null, false, true, { code: 'validation_error_validate_files', subCode: errorMessages.EMPTY_FILE });
        fail = true;
        errorTypes.add(errorMessages.EMPTY_FILE);
      }
      if (file.size > this.limits.maxFileSize) {
        if (this.MULTI_FILE) {
          await this.dispatchErrorToast('validation_warn_validate_files', null, `File too large: ${file.size}`, true, true, { code: 'validation_warn_validate_files', subCode: errorMessages.FILE_TOO_LARGE });
          this.multiFileValidationFailure = true;
        } else await this.dispatchErrorToast(errorMessages.FILE_TOO_LARGE, null, null, false, true, { code: 'validation_error_validate_files', subCode: errorMessages.FILE_TOO_LARGE });
        fail = true;
        errorTypes.add(errorMessages.FILE_TOO_LARGE);
      }
      if (!fail) {
        allFilesFailed = false;
        validFiles.push(file);
      }
    }
    if (allFilesFailed) {
      if (this.MULTI_FILE) {
        const firstErrorType = Array.from(errorTypes)[0];
        if (errorTypes.size === 1) {
          await this.dispatchErrorToast(firstErrorType, null, null, false, true, { code: 'validation_error_validate_files', subCode: firstErrorType });
        } else {
          const singleFileErrorType = this.convertToSingleFileErrorMessage(firstErrorType);
          const errorDesc = Array.from(errorTypes).join(', ');
          await this.dispatchErrorToast(singleFileErrorType, null, `All ${files.length} files failed validation. Error Types: ${errorDesc}`, false, true, { code: 'validation_error_validate_files', subCode: singleFileErrorType, desc: errorDesc });
        }
      }
      return { isValid: false, validFiles };
    }
    return { isValid: true, validFiles };
  }

  async showTransitionScreen() {
    this.transitionScreen?.clearProgressBarHandler();
    const { default: TransitionScreen } = await import(`${getUnityLibs()}/scripts/transition-screen.js`);
    this.transitionScreen = new TransitionScreen(this.transitionScreen.splashScreenEl, this.initActionListeners, this.LOADER_LIMIT, this.workflowCfg);
    await this.transitionScreen.showSplashScreen();
  }

  async getRedirectUrl(cOpts) {
    const postOpts = await getApiCallOptions('POST', unityConfig.apiKey, this.getAdditionalHeaders() || {}, { body: JSON.stringify(cOpts) });
    this.promiseStack.push(
      this.networkUtils.fetchFromServiceWithRetry(
        this.acrobatApiConfig.connectorApiEndPoint,
        postOpts,
      ),
    );
    await Promise.all(this.promiseStack)
      .then(async (resArr) => {
        const { response } = resArr[resArr.length - 1];
        if (!response?.url) throw new Error('Error connecting to App');
        let redirectUrl = response.url;
        if (getMatchedDomain(this.workflowCfg.targetCfg.domainMap) === 'acrobat') {
          const localePrefix = getConfig()?.locale?.prefix?.replace('/', '');
          if (localePrefix) {
            const url = new URL(response.url);
            if (!url.pathname.startsWith(`/${localePrefix}/`)) {
              url.pathname = `/${localePrefix}${url.pathname}`.replace(/\/+/g, '/');
            }
            redirectUrl = url.href;
          }
        }
        this.redirectUrl = redirectUrl;
      })
      .catch(async (e) => {
        await this.showTransitionScreen();
        await this.dispatchErrorToast('pre_upload_error_fetch_redirect_url', e.status || 500, `Exception thrown when retrieving redirect URL. Message: ${e.message}, Options: ${JSON.stringify(cOpts)}`, false, e.showError, {
          code: 'pre_upload_error_fetch_redirect_url',
          subCode: e.status,
          desc: e.message,
        });
      });
  }

  getComputedRedirectParams(queryString) {
    const params = this.workflowCfg.targetCfg?.redirectParams;
    if (!params) return queryString;
    let updatedQuery = queryString || '';
    for (const [key, cfg] of Object.entries(params)) {
      if (cfg.source !== 'pageUrlPath') continue;
      const path = window.location.pathname;
      const after = cfg.stripPrefix ? path.split(cfg.stripPrefix)[1] : path.slice(1);
      if (!after) continue;
      const value = cfg.transform === 'reverseSegments'
        ? after.split('/').filter(Boolean).reverse().join('_')
        : after;
      const encodedValue = encodeURIComponent(value);
      const paramRegex = new RegExp(`(^|&)(${key}=)[^&]*`);
      if (paramRegex.test(updatedQuery)) {
        updatedQuery = updatedQuery.replace(paramRegex, `$1${key}=${encodedValue}`);
      } else {
        updatedQuery = updatedQuery ? `${updatedQuery}&${key}=${encodedValue}` : `${key}=${encodedValue}`;
      }
    }
    return updatedQuery;
  }

  async handleRedirect(cOpts, filesData) {
    cOpts.payload.referrer = this.workflowCfg.referrer || cOpts.payload.verb;
    try {
      cOpts.payload.newUser = !localStorage.getItem('unity.user');
      const numAttempts = parseInt(localStorage.getItem(`${this.workflowCfg.enabledFeatures[0]}_attempts`), 10) || 0;
      const trialMapping = {
        0: '1st',
        1: '2nd',
      };
      cOpts.payload.attempts = trialMapping[numAttempts] || '2+';
    } catch (e) {
      cOpts.payload.newUser = true;
      cOpts.payload.attempts = '1st';
    }
    if (!(cOpts.payload.feedback)) {
      if (this.multiFileValidationFailure) cOpts.payload.feedback = 'uploaderror';
      if (this.showInfoToast) cOpts.payload.feedback = 'nonpdf';
    }
    if (this.pageConfigPromise) await this.pageConfigPromise;
    if (this.experimentData && (this.experimentViaPageConfig || this.workflowCfg.targetCfg?.experimentationOn?.includes(this.workflowCfg.enabledFeatures[0]))) {
      cOpts.payload.variationId = this.experimentData.variationId;
    }
    if (this.workflowCfg.enabledFeatures[0] === 'resume-builder' && this.signedOut === true) {
      if (this.resumeForkChoice === 'sharpen') cOpts.payload.variationId = 'sharpen';
      else if (this.resumeForkChoice === 'refresh') delete cOpts.payload.variationId;
    }
    await this.getRedirectUrl(cOpts);
    if (!this.redirectUrl) return false;
    const [baseUrl, queryString] = this.redirectUrl.split('?');
    const additionalParams = unityConfig.env === 'stage' ? `${window.location.search.slice(1)}&` : '';
    const updatedQuery = this.getComputedRedirectParams(queryString);
    this.redirectUrl = `${baseUrl}?${additionalParams}${updatedQuery}`;
    this.dispatchAnalyticsEvent('redirectUrl', { ...filesData, redirectUrl: this.redirectUrl });
    return true;
  }

  async handleSingleFileUpload(files) {
    this.filesData = { ...this.filesData, uploadType: 'sfu' };
    if (this.signedOut) await this.uploadHandler.singleFileGuestUpload(files[0], this.filesData);
    else await this.uploadHandler.singleFileUserUpload(files[0], this.filesData);
  }

  async handleMultiFileUpload(files) {
    this.MULTI_FILE = true;
    this.LOADER_LIMIT = 65;
    this.filesData = { ...this.filesData, uploadType: 'mfu' };
    this.dispatchAnalyticsEvent('multifile', this.filesData);
    if (this.signedOut) await this.uploadHandler.multiFileGuestUpload(files, this.filesData);
    else await this.uploadHandler.multiFileUserUpload(files, this.filesData);
  }

  getUploadHandlerUrl() {
    return `${getUnityLibs()}/core/workflow/${this.workflowCfg.name}/upload-handler.js`;
  }

  async initUploadHandler() {
    const { default: UploadHandler } = await import(this.getUploadHandlerUrl());
    this.uploadHandler = new UploadHandler(this, this.networkUtils);
  }

  async warmUploadHandler() {
    await import(this.getUploadHandlerUrl());
  }

  async getMimeType(file) {
    const { getMimeType } = await import('../../../utils/FileUtils.js');
    return getMimeType(file.name);
  }

  async warmSplashFragment() {
    if (this.transitionScreen) await this.transitionScreen.loadSplashFragment();
  }

  async warmUploadAssets() {
    if (this.assetsWarmed) return;
    this.assetsWarmed = true;
    await Promise.allSettled([
      this.warmSplashFragment(),
      this.warmVerbLimits(),
      this.warmUploadHandler(),
      this.warmPdfliteIfNeeded(),
    ]);
  }

  shouldWarmPdflite() {
    const verb = this.workflowCfg.enabledFeatures[0];
    const { targetCfg } = this.workflowCfg;
    return (targetCfg.pdfIntegrityCheckVerbs || []).includes(verb)
      || (targetCfg.pdfAcroformCheckVerbs || []).includes(verb)
      || (targetCfg.pdfScannedCheckVerbs || []).includes(verb)
      || (ActionBinder.LIMITS_MAP[verb] || []).some((key) => key.includes('page-limit'));
  }

  async warmPdfliteIfNeeded() {
    if (!this.shouldWarmPdflite()) return;
    const { warmPdflite } = await import('../../../scripts/pdflite-validator.js');
    await warmPdflite();
  }

  async filterFilesWithPdflite(files) {
    const verb = this.workflowCfg.enabledFeatures[0];
    const runIntegrityCheck = (this.workflowCfg.targetCfg.pdfIntegrityCheckVerbs || []).includes(verb);
    const runAcroformCheck = (this.workflowCfg.targetCfg.pdfAcroformCheckVerbs || []).includes(verb);
    const runScannedCheck = (this.workflowCfg.targetCfg.pdfScannedCheckVerbs || []).includes(verb);
    const runPageCountCheck = !!this.limits.pageLimit;
    if (!runIntegrityCheck && !runAcroformCheck && !runScannedCheck && !runPageCountCheck) return files;
    if (!files.some((file) => file.type === 'application/pdf')) return files;
    try {
      const { validateFilesWithPdflite, getPageCountErrorCode } = await import('../../../scripts/pdflite-validator.js');
      const errorMessages = this.MULTI_FILE ? ActionBinder.MULTI_FILE_ERROR_MESSAGES : ActionBinder.SINGLE_FILE_ERROR_MESSAGES;
      const { passed, failed, results } = await validateFilesWithPdflite(files, this.limits, runScannedCheck);
      let remaining = passed;
      const applyPdfliteCheck = async (enabled, matches, errorKey, describe) => {
        if (!enabled || !Array.isArray(results)) return;
        const remainingSet = new Set(remaining);
        const matched = results.filter((r) => r.ok && remainingSet.has(r.file) && matches(r));
        if (matched.length === 0) return;
        const matchedFiles = new Set(matched.map((r) => r.file));
        remaining = remaining.filter((f) => !matchedFiles.has(f));
        const errorCode = errorMessages[errorKey];
        await this.dispatchErrorToast(errorCode, null, describe(matched.length), false, true, { code: 'validation_error_validate_files', subCode: errorCode });
        if (this.MULTI_FILE) this.multiFileValidationFailure = true;
      };
      await applyPdfliteCheck(
        runIntegrityCheck,
        (r) => r.isEmpty === true,
        'EMPTY_FILE',
        (n) => `${n} file(s) are empty`,
      );
      await applyPdfliteCheck(
        runIntegrityCheck,
        (r) => r.isEncrypted === true || r.isPasswordProtected === true || r.isCorrupted === true,
        'PASSWORD_PROTECTED',
        (n) => `${n} file(s) encrypted, password-protected, or corrupted`,
      );
      await applyPdfliteCheck(
        runAcroformCheck,
        (r) => r.hasAcroForm === true,
        'ACROFORM_NOT_SUPPORTED',
        (n) => `${n} file(s) contain a form; forms are not supported`,
      );
      await applyPdfliteCheck(
        runScannedCheck,
        (r) => r.isScanned === true,
        'SCANNED_DOCUMENT',
        (n) => `${n} file(s) are scanned documents`,
      );
      if (runPageCountCheck && failed && failed.length > 0) {
        const errorInfo = getPageCountErrorCode(failed, results, this.MULTI_FILE, errorMessages);
        if (errorInfo?.shouldDispatch && errorInfo.errorCode) {
          await this.dispatchErrorToast(errorInfo.errorCode, null, null, false, true, { code: errorInfo.errorCode });
          if (errorInfo.returnEmpty) return [];
        }
        if (errorInfo?.setValidationFailure) this.multiFileValidationFailure = true;
      }
      return remaining;
    } catch (error) {
      await this.dispatchErrorToast('error_generic', 500, `Exception during PDF validation: ${error.message}`, true);
      return files;
    }
  }

  async validateWordFilePageCount(files) {
    if (!this.limits.pageLimit?.maxNumPages || files.length === 0) return files;
    try {
      const file = files[0];
      let pageCount = null;
      if (file.type === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document') {
        const { getDocxPageCount } = await import('../../../scripts/docx-validator.js');
        pageCount = await getDocxPageCount(file);
      } else if (file.type === 'application/msword') {
        const { getDocPageCount } = await import('../../../scripts/doc-validator.js');
        pageCount = await getDocPageCount(file);
      }
      if (pageCount !== null && pageCount > this.limits.pageLimit.maxNumPages) {
        const errorCode = ActionBinder.SINGLE_FILE_ERROR_MESSAGES.OVER_MAX_PAGE_COUNT;
        await this.dispatchErrorToast(errorCode, null, null, false, true, { code: errorCode });
        return [];
      }
    } catch (error) {
      await this.dispatchErrorToast('error_generic', 500, `Exception during Word page count validation: ${error.message}`, true);
    }
    return files;
  }

  isResumeForkEnabled() {
    return this.workflowCfg.enabledFeatures[0] === 'resume-builder'
      && this.signedOut === true
      && this.block.getAttribute('data-show-resume-fork') === 'true';
  }

  async requestResumeFork() {
    try {
      return await new Promise((resolve, reject) => {
        const signal = this.getAbortSignal();
        let settled = false;
        let loadTimeoutId;
        let onResponse;
        let onModalLoaded;
        let onAbort;

        const cleanup = () => {
          clearTimeout(loadTimeoutId);
          this.block.removeEventListener('unity:resume-fork-response', onResponse);
          window.removeEventListener('milo:modal:loaded', onModalLoaded);
          signal.removeEventListener('abort', onAbort);
          this.cancelResumeFork = null;
        };

        const finish = (choice, error) => {
          if (settled) return;
          settled = true;
          cleanup();
          if (error) reject(error);
          else resolve(choice);
        };

        onResponse = ({ detail }) => {
          const { action, choice } = detail ?? {};
          if (action === 'cancel-fork') {
            finish(null);
            return;
          }
          if (action === 'continue-fork' && ['sharpen', 'refresh'].includes(choice)) {
            finish(choice);
            return;
          }
          finish(null, new Error('Invalid resume fork response'));
        };

        onModalLoaded = ({ detail }) => {
          if (detail?.id !== 'resume-upload-fork') return;
          clearTimeout(loadTimeoutId);
        };

        onAbort = () => finish(null);
        this.cancelResumeFork = onAbort;
        this.block.addEventListener('unity:resume-fork-response', onResponse);
        window.addEventListener('milo:modal:loaded', onModalLoaded);
        signal.addEventListener('abort', onAbort, { once: true });
        loadTimeoutId = setTimeout(() => {
          finish(null, new Error('Resume fork modal did not load within 15 seconds'));
        }, 15000);

        if (signal.aborted) {
          finish(null);
          return;
        }

        try {
          this.block.dispatchEvent(new CustomEvent('unity:show-resume-fork'));
        } catch (error) {
          finish(null, error);
        }
      });
    } catch (error) {
      await this.dispatchErrorToast('error_generic', 500, error.message, false, true, {
        code: 'pre_upload_error_resume_fork',
        desc: error.message,
      });
      return null;
    }
  }

  async handleFileUpload(files) {
    if (this.cancelResumeFork) return;
    const abortSignal = this.getAbortSignal();
    const verbsWithoutFallback = this.workflowCfg.targetCfg.verbsWithoutMfuToSfuFallback;
    const sanitizedFiles = await Promise.all(files.map(async (file) => {
      const sanitizedFileName = await this.sanitizeFileName(file.name);
      const mimeType = (await this.getMimeType(file)) || file.type;
      return new File([file], sanitizedFileName, { type: mimeType, lastModified: file.lastModified });
    }));
    this.MULTI_FILE = files.length > 1;
    const prevalidatedFiles = await this.filterFilesWithPdflite(sanitizedFiles);
    if (prevalidatedFiles.length === 0) return;
    const wordValidatedFiles = (this.workflowCfg.targetCfg.wordPageCountVerbs || []).includes(this.workflowCfg.enabledFeatures[0])
      ? await this.validateWordFilePageCount(prevalidatedFiles)
      : prevalidatedFiles;
    if (wordValidatedFiles.length === 0) return;
    const { isValid, validFiles } = await this.validateFiles(wordValidatedFiles);
    if (!isValid) return;
    if (this.isResumeForkEnabled()) {
      this.resumeForkChoice = await this.requestResumeFork();
      if (!this.resumeForkChoice) {
        this.dispatchAnalyticsEvent('cancel', { ...this.filesData, workflowStep: 'preuploading' });
        this.filesData = {};
        return;
      }
    }
    try {
      if (!this.pageConfigPromise && !this.pageConfigFetched) this.pageConfigPromise = this.ensurePageConfig();
      await this.pageConfigReady;
      if (abortSignal.aborted) return;
      await this.initUploadHandler();
      if (abortSignal.aborted) return;
      if (files.length === 1 || (validFiles.length === 1 && !verbsWithoutFallback.includes(this.workflowCfg.enabledFeatures[0]))) {
        await this.handleSingleFileUpload(validFiles);
      } else {
        await this.handleMultiFileUpload(validFiles);
      }
    } finally {
      this.resumeForkChoice = null;
    }
  }

  getVerbLimitsUrl(workflowName = this.workflowCfg.name) {
    return `${getUnityLibs()}/core/workflow/${workflowName}/limits.json`;
  }

  async getVerbLimits() {
    if (!this.limitsPromise) {
      this.limitsPromise = this.loadVerbLimits(
        this.workflowCfg.name,
        ActionBinder.LIMITS_MAP[this.workflowCfg.enabledFeatures[0]],
      );
    }
    const limits = await this.limitsPromise;
    if (!limits || Object.keys(limits).length === 0) this.limitsPromise = null;
    return limits;
  }

  async warmVerbLimits() {
    await fetch(this.getVerbLimitsUrl());
  }

  async loadVerbLimits(workflowName, keys) {
    try {
      const response = await fetch(this.getVerbLimitsUrl(workflowName));
      if (!response.ok) throw new Error('Error loading verb limits');
      const limits = await response.json();
      const combinedLimits = keys.reduce((acc, key) => {
        if (limits[key]) {
          Object.entries(limits[key]).forEach(([k, v]) => {
            if (acc[k] && Array.isArray(acc[k]) && Array.isArray(v)) acc[k] = [...new Set([...acc[k], ...v])];
            else acc[k] = v;
          });
        }
        return acc;
      }, {});
      if (!combinedLimits || Object.keys(combinedLimits).length === 0) {
        await this.dispatchErrorToast('error_generic', 500, 'No verb limits found', false, true, {
          code: 'pre_upload_error_empty_verb_limits',
          desc: 'No verb limits found',
        });
      }
      return combinedLimits;
    } catch (e) {
      await this.dispatchErrorToast('error_generic', 500, `Exception thrown when loading verb limits: ${e.message}`, false, true, {
        code: 'pre_upload_error_loading_verb_limits',
        subCode: e.status,
        desc: e.message,
      });
      return {};
    }
  }

  async processSingleFile(files) {
    this.limits = await this.getVerbLimits();
    if (!this.limits || Object.keys(this.limits).length === 0) return;
    if (!files || files.length > this.limits.maxNumFiles) {
      await this.dispatchErrorToast('validation_error_only_accept_one_file');
      return;
    }
    const file = files[0];
    if (!file) return;
    await this.handleFileUpload(files);
  }

  async processHybrid(files) {
    if (!files) {
      await this.dispatchErrorToast('validation_error_only_accept_one_file');
      return;
    }
    this.limits = await this.getVerbLimits();
    if (!this.limits || Object.keys(this.limits).length === 0) return;
    await this.handleFileUpload(files);
  }

  delay(ms) {
    return new Promise((res) => { setTimeout(() => { res(); }, ms); });
  }

  isDirectUploadVerb(fileSize) {
    const { targetCfg, enabledFeatures } = this.workflowCfg;
    const isExtendedVerb = targetCfg.directUploadMaxSizeExtendedVerbs?.includes(enabledFeatures?.[0]);
    const directUploadMaxSize = (isExtendedVerb
      ? targetCfg.directUploadMaxSizeExtended ?? targetCfg.directUploadMaxSize
      : targetCfg.directUploadMaxSize) || 0;
    return fileSize != null && fileSize <= directUploadMaxSize;
  }

  async runProgressBarUpdate(splashLayer) {
    try {
      this.transitionScreen.updateProgressBar(splashLayer, 100);
    } catch (error) {
      await this.dispatchErrorToast('warn_update_no_progress_bar', null, error.message, true, true, {
        code: 'warn_update_no_progress_bar',
        desc: error.message,
      });
    }
  }

  async continueInApp() {
    if (!this.redirectUrl || !(this.operations.length || this.redirectWithoutUpload)) return;
    if (!this.transitionScreen) {
      const { default: TransitionScreen } = await import(`${getUnityLibs()}/scripts/transition-screen.js`);
      this.transitionScreen = new TransitionScreen(this.splashScreenEl, this.initActionListeners, this.LOADER_LIMIT, this.workflowCfg);
    }
    this.LOADER_LIMIT = 100;
    this.transitionScreen.LOADER_LIMIT = 100;
    this.transitionScreen.clearProgressBarHandler();
    // Redirect is committed from here on; Cancel can no longer stop it, so hide it (per design).
    this.transitionScreen.toggleCancelButton(false);
    const splashLayer = this.transitionScreen.splashScreenEl;
    if (this.isDirectUploadVerb(this.filesData?.size)) await this.runProgressBarUpdate(splashLayer);
    else this.transitionScreen.updateProgressBar(splashLayer, 100);
    try {
      await this.delay(500);
      // Cancel may clear redirectUrl during the final delay; navigating now would reload the page with "&undefined".
      if (!this.redirectUrl) return;
      const [baseUrl, queryString] = this.redirectUrl.split('?');
      if (getMatchedDomain(this.workflowCfg.targetCfg.domainMap) === 'acrobat') {
        document.cookie = `dc_fl=1;domain=.adobe.com;path=/;expires=${new Date(Date.now() + 30 * 1000).toUTCString()}`;
      }
      if (this.multiFileFailure && !this.redirectUrl.includes('feedback=') && this.redirectUrl.includes('#folder')) {
        window.location.href = `${baseUrl}?feedback=${this.multiFileFailure}&redirectTime=${Date.now()}&${queryString}`;
      } else window.location.href = `${baseUrl}?${this.redirectWithoutUpload === false ? `UTS_Uploaded=${this.uploadTimestamp}&` : ''}redirectTime=${Date.now()}&${queryString}`;
    } catch (e) {
      await this.transitionScreen.showSplashScreen();
      await this.dispatchErrorToast('error_generic', 500, `Exception thrown when redirecting to product; ${e.message}`, false, e.showError, {
        code: 'upload_error_redirect_to_app',
        subCode: e.status,
        desc: e.message,
      });
    }
  }

  async cancelAcrobatOperation() {
    if (this.cancelResumeFork) {
      this.cancelResumeFork();
      return;
    }
    this.resumeForkChoice = null;
    await this.showTransitionScreen();
    this.redirectUrl = '';
    this.operations = [];
    this.filesData = this.filesData || {};
    this.filesData.workflowStep = this.isUploading ? 'uploading' : 'preuploading';
    this.dispatchAnalyticsEvent('cancel', this.filesData);
    this.setIsUploading(false);
    this.abortController.abort();
    this.abortController = new AbortController();
    const e = new Error('Operation termination requested.');
    e.showError = false;
    const cancelPromise = Promise.reject(e);
    this.promiseStack.unshift(cancelPromise);
  }

  async loadTransitionScreen() {
    if (!this.transitionScreen) {
      try {
        const { default: TransitionScreen } = await import(`${getUnityLibs()}/scripts/transition-screen.js`);
        this.transitionScreen = new TransitionScreen(this.splashScreenEl, this.initActionListeners, this.LOADER_LIMIT, this.workflowCfg);
        await this.transitionScreen.delayedSplashLoader();
      } catch (error) {
        await this.dispatchErrorToast('pre_upload_error_transition_screen', null, `Error loading transition screen, Error: ${error}`, false, true, { code: 'pre_upload_error_transition_screen' });
        throw error;
      }
    }
  }

  async acrobatActionMaps(value, files, totalFileSize, eventName) {
    if (value === 'upload' && this.resumeForkUploadActive) return;
    await this.loadTransitionScreen();
    await this.handlePreloads();
    if (this.signedOut === undefined) {
      if (this.tokenError) await this.initialize();
      else await this.initializationPromise;
      if (this.tokenError) {
        const errorDetails = this.tokenError;
        await this.dispatchErrorToast('pre_upload_error_fetching_access_token', null, `Could not fetch access token; Error: ${JSON.stringify(errorDetails.originalError)}`, false, true, {
          code: 'pre_upload_error_fetching_access_token',
          desc: errorDetails,
        });
        return;
      }
    }
    if (!this.redirectReadyBound) {
      this.redirectReadyBound = true;
      window.addEventListener('DCUnity:RedirectReady', async () => {
        await this.continueInApp();
      });
    }
    if (!this.workflowCfg.enabledFeatures?.length || !ActionBinder.LIMITS_MAP[this.workflowCfg.enabledFeatures[0]]) {
      await this.dispatchErrorToast('error_generic', 500, 'Invalid or missing verb configuration on Unity', false, true, { code: 'pre_upload_error_missing_verb_config' });
      return;
    }
    const uploadType = ActionBinder.LIMITS_MAP[this.workflowCfg.enabledFeatures[0]][0];
    switch (value) {
      case 'upload': {
        if (this.resumeForkUploadActive) return;
        this.resumeForkUploadActive = this.isResumeForkEnabled();
        this.promiseStack = [];
        this.filesData = { type: this.isMixedFileTypes(files), size: totalFileSize, count: files.length, uploadType: files.length > 1 ? 'mfu' : 'sfu' };
        this.dispatchAnalyticsEvent(eventName, this.filesData);
        try {
          if (uploadType === 'single') await this.processSingleFile(files);
          else if (uploadType === 'hybrid') await this.processHybrid(files);
        } finally {
          this.resumeForkUploadActive = false;
        }
        break;
      }
      case 'interrupt':
        await this.cancelAcrobatOperation();
        break;
      default:
        break;
    }
    if (this.redirectWithoutUpload) await this.continueInApp();
  }

  extractFiles(e) {
    const files = [];
    let totalFileSize = 0;
    if (e.dataTransfer?.items) {
      [...e.dataTransfer.items].forEach((item) => {
        if (item.kind === 'file') {
          const file = item.getAsFile();
          files.push(file);
          totalFileSize += file.size;
        }
      });
    } else if (e.target?.files) {
      [...e.target.files].forEach((file) => {
        files.push(file);
        totalFileSize += file.size;
      });
    }
    return { files, totalFileSize };
  }

  setAssetId(assetId) {
    this.filesData.assetId = assetId;
  }

  async initActionListeners(b = this.block, actMap = this.actionMap) {
    for (const [key, value] of Object.entries(actMap)) {
      const el = b.querySelector(key) ?? document.querySelector(key);
      if (!el) return;
      switch (true) {
        case el.nodeName === 'A':
          el.addEventListener('click', async (e) => {
            e.preventDefault();
            await this.acrobatActionMaps(value);
          });
          break;
        case el.nodeName === 'DIV':
          el.addEventListener('dragover', (e) => {
            e.preventDefault();
            this.warmUploadAssets();
          });
          el.addEventListener('drop', async (e) => {
            e.preventDefault();
            const { files, totalFileSize } = this.extractFiles(e);
            await this.acrobatActionMaps(value, files, totalFileSize, 'drop');
          });
          break;
        case el.nodeName === 'BODY': {
          const onDragOver = (e) => {
            e.preventDefault();
            this.warmUploadAssets();
          };
          const onDrop = async (e) => {
            e.preventDefault();
            const { files, totalFileSize } = this.extractFiles(e);
            await this.acrobatActionMaps(value, files, totalFileSize, 'drop');
          };
          const observer = new IntersectionObserver(([entry]) => {
            if (entry.isIntersecting) {
              el.addEventListener('dragover', onDragOver);
              el.addEventListener('drop', onDrop);
            } else {
              el.removeEventListener('dragover', onDragOver);
              el.removeEventListener('drop', onDrop);
            }
          });
          observer.observe(b.querySelector(this.workflowCfg.targetCfg.selector));
          break;
        }
        case el.nodeName === 'INPUT':
          el.addEventListener('click', () => { this.warmUploadAssets(); }, { once: true });
          el.addEventListener('change', async (e) => {
            const { files, totalFileSize } = this.extractFiles(e);
            await this.acrobatActionMaps(value, files, totalFileSize, 'change');
            e.target.value = '';
          });
          break;
        default:
          break;
      }
    }
    if (b === this.block) {
      this.loadTransitionScreen();
      this.pageConfigPromise = this.ensurePageConfig();
    }
  }
}
