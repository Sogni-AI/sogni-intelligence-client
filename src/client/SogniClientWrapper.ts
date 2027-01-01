/**
 * Enhanced Sogni Client Wrapper
 * Provides a simplified, promise-based interface to the Sogni AI SDK
 */

import { EventEmitter } from 'events';
import { SogniClient, Project, Job, ChatStream, isVideoSegmentationModel } from '@sogni-ai/sogni-client';
import { isVideoUpscaleModelId } from '../media/videoUpscale.js';
import { MING_IMAGE_MODEL_ID } from '../media/mingImage.js';
import { resolvePixverseVideoModelId, getWan22VideoSizeRefusal, isMinimaxH3TwoStageModelId } from '../media/videoSettings.js';
import { MINIMAX_H3_MAX_KEYFRAMES } from '../media/minimaxH3Keyframes.js';
import type {
  SogniClientConfig,
  SogniAttributionConfig,
  AuthType,
  ProjectConfig,
  ImageProjectConfig,
  VideoProjectConfig,
  AudioProjectConfig,
  ProjectResult,
  ProjectProgress,
  ConnectionStatus,
  ConnectionState,
  ModelInfo,
  BalanceInfo,
  AccountInfo,
  SubscriptionEntitlementSnapshot,
  SizePreset,
  GetModelsOptions,
  ClientEventCallbacks,
  JobCompletedData,
  JobFailedData,
  QwenImageEditConfig,
  ProjectEvent,
  JobEvent,
  InputMedia,
  VideoCostEstimateParams,
  AudioCostEstimateParams,
  CostEstimate,
  ChatMessage,
  ChatCompletionParams,
  ChatCompletionChunk,
  ChatCompletionResult,
  ChatJobStateEvent,
  LLMCostEstimation,
  LLMModelInfo,
  ChatErrorData,
  CreativeWorkflowEvent,
  CreativeWorkflowRecord,
  CreativeWorkflowSseEvent,
  ListCreativeWorkflowOptions,
  StartCreativeWorkflowOptions,
  StartCreativeWorkflowParams,
  StreamCreativeWorkflowEventsOptions,
} from '../types/index.js';
import { ClientEvent } from '../types/index.js';
import {
  SogniError,
  SogniConnectionError,
  SogniAuthenticationError,
  SogniProjectError,
  SogniTimeoutError,
  SogniModelNotFoundError,
  SogniModelConsentRequiredError,
  SogniModelNotYetAvailableError,
  SogniValidationError,
  errorMessageOf,
  isErrorRecord,
} from '../utils/errors.js';
import { modelConsentRequiredPayloadFromError } from '../media/modelConsentRequired.js';
import { modelNotYetAvailablePayloadFromError } from '../media/modelNotYetAvailable.js';
import {
  generateAppId,
  validateClientConfig,
  validateProjectConfig,
  isImageProjectConfig,
  isVideoProjectConfig,
  isAudioProjectConfig,
  waitFor,
  retry,
  reconnectDecision,
  isRetryableProjectSubmitError,
  errorRetryAfterMs,
  getMaxContextImages,
  getVideoDimensionRules,
  isHappyHorseVideoModel,
  isHappywanVideoModel,
  isLtxVideoModel,
  isLooseReferenceVideoModel,
  isMiniMaxH3VideoModel,
  isSeedance25VideoModel,
  isSeedance26VideoModel,
  isSeedanceVideoModel,
  isWanVideoModel,
} from '../utils/helpers.js';
import { pixverseArgumentError } from '../media/pixverse.js';
import { isRegisteredWan3VideoModelId } from '../utils/videoModelIds.js';
import { redactPayload } from '../replay/redact.js';

const LTX2_FRAME_STEP = 8;
const MINIMAX_H3_FPS = 24;
const MINIMAX_H3_MAX_FRAMES = 362;
// Opt-in models: used only when a caller names them, never as a default by worker count.
const EXPLICIT_ONLY_MODEL_IDS: ReadonlySet<string> = new Set([
  MING_IMAGE_MODEL_ID,
  'moss_image_sft_int8_convrot_steppe_2x',
  'kandinsky_imagesr2_int8_convrot',
]);

const activeCustomTlsClients = new Set<SogniClientWrapper>();
let savedNodeTlsRejectUnauthorized: string | undefined;
let hasSavedNodeTlsRejectUnauthorized = false;

function acquireTlsSetting(instance: SogniClientWrapper): void {
  if (!activeCustomTlsClients.has(instance)) {
    if (activeCustomTlsClients.size === 0) {
      savedNodeTlsRejectUnauthorized = process.env.NODE_TLS_REJECT_UNAUTHORIZED;
      hasSavedNodeTlsRejectUnauthorized = Object.prototype.hasOwnProperty.call(
        process.env,
        'NODE_TLS_REJECT_UNAUTHORIZED',
      );
    }
    activeCustomTlsClients.add(instance);
  }
  process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
}

function releaseTlsSetting(instance: SogniClientWrapper): void {
  if (!activeCustomTlsClients.delete(instance)) {
    return;
  }
  if (activeCustomTlsClients.size === 0) {
    if (hasSavedNodeTlsRejectUnauthorized && savedNodeTlsRejectUnauthorized !== undefined) {
      process.env.NODE_TLS_REJECT_UNAUTHORIZED = savedNodeTlsRejectUnauthorized;
    } else {
      delete process.env.NODE_TLS_REJECT_UNAUTHORIZED;
    }
    savedNodeTlsRejectUnauthorized = undefined;
    hasSavedNodeTlsRejectUnauthorized = false;
  }
}

function isBinaryMediaValue(value: unknown): boolean {
  return (
    Buffer.isBuffer(value) ||
    ArrayBuffer.isView(value) ||
    value instanceof ArrayBuffer ||
    (typeof Blob !== 'undefined' && value instanceof Blob)
  );
}

function prepareConfigForRedaction(
  value: unknown,
  depth = 0,
  seen = new WeakSet<object>(),
): unknown {
  if (depth > 32) return '[truncated]';
  if (value === null || value === undefined) return value;
  if (typeof value === 'string' || typeof value === 'number' || typeof value === 'boolean') {
    return value;
  }
  if (typeof value === 'function') return '[function]';
  if (typeof value === 'object') {
    if (isBinaryMediaValue(value)) return '[binary]';
    if (value instanceof Date) return value.toISOString();
    if (seen.has(value)) return '[circular]';
    seen.add(value);
    try {
      if (Array.isArray(value)) {
        return value.map((item) => prepareConfigForRedaction(item, depth + 1, seen));
      }
      return Object.fromEntries(
        Object.entries(value as Record<string, unknown>).map(([key, val]) => [
          key,
          prepareConfigForRedaction(val, depth + 1, seen),
        ]),
      );
    } finally {
      seen.delete(value);
    }
  }
  return String(value);
}

function freezeAttributionDefaults(
  attribution: SogniAttributionConfig | undefined,
): SogniAttributionConfig | undefined {
  if (!attribution) return undefined;
  const connection = attribution.connection
    ? Object.freeze({ ...attribution.connection })
    : undefined;
  const workload = attribution.workload
    ? Object.freeze({ ...attribution.workload })
    : undefined;
  return Object.freeze({
    ...(connection ? { connection } : {}),
    ...(workload ? { workload } : {}),
  });
}

/**
 * Internal configuration type with resolved defaults
 */
interface InternalConfig {
  username: string;
  password: string;
  apiKey?: string;
  appSource?: string;
  attribution?: SogniAttributionConfig;
  appId: string;
  network: 'fast' | 'relaxed';
  testnet?: boolean;
  socketEndpoint?: string;
  restEndpoint?: string;
  disableSocket?: boolean;
  multiInstance?: boolean;
  savedUploads?: boolean;
  allowInsecureTLS?: boolean;
  autoConnect: boolean;
  onConnectionTakeover?: () => void;
  reconnect: boolean;
  reconnectInterval: number;
  maxReconnectInterval: number;
  maxReconnectAttempts: number;
  timeout: number;
  debug: boolean;
  authType: AuthType;
}

/**
 * Enhanced Sogni Client with improved developer experience
 */
export class SogniClientWrapper extends EventEmitter {
  private client: SogniClient | null = null;
  private config: InternalConfig;
  private connectionState: ConnectionState;
  private reconnectTimer: NodeJS.Timeout | null = null;
  private isReconnecting: boolean = false;
  private projectEventHandler: ((event: ProjectEvent) => void) | null = null;
  private jobEventHandler: ((event: JobEvent) => void) | null = null;
  private chatTokenEventHandler: ((chunk: ChatCompletionChunk) => void) | null = null;
  private chatCompletedEventHandler: ((result: ChatCompletionResult) => void) | null = null;
  private chatErrorEventHandler: ((error: ChatErrorData) => void) | null = null;
  private chatJobStateEventHandler: ((state: ChatJobStateEvent) => void) | null = null;
  private chatModelsUpdatedEventHandler: ((models: Record<string, LLMModelInfo>) => void) | null = null;
  private projectEtaSeconds = new Map<string, number>();

  constructor(config: SogniClientConfig) {
    super();

    // Avoid Node's special-case 'error' event crashing the process when users
    // haven't attached an error listener yet (especially with autoConnect).
    this.on(ClientEvent.ERROR, (_error) => {});

    // Validate configuration
    validateClientConfig(config);

    // Set defaults - username/password default to empty for cookie auth
    this.config = {
      username: config.username || '',
      password: config.password || '',
      apiKey: config.apiKey,
      appSource: config.appSource?.trim() || undefined,
      attribution: freezeAttributionDefaults(config.attribution),
      appId: config.appId || generateAppId(),
      network: config.network || 'fast',
      testnet: config.testnet,
      socketEndpoint: config.socketEndpoint,
      restEndpoint: config.restEndpoint,
      disableSocket: config.disableSocket,
      multiInstance: config.multiInstance,
      savedUploads: config.savedUploads,
      allowInsecureTLS: config.allowInsecureTLS,
      autoConnect: config.autoConnect !== false,
      onConnectionTakeover: config.onConnectionTakeover,
      reconnect: config.reconnect !== false,
      reconnectInterval: config.reconnectInterval || 5000,
      maxReconnectInterval: config.maxReconnectInterval || 300000,
      maxReconnectAttempts: config.maxReconnectAttempts ?? 10,
      timeout: config.timeout || 300000, // 5 minutes default
      debug: config.debug || false,
      authType: config.authType || (config.apiKey ? 'apiKey' : 'token'),
    };

    // Initialize connection state
    this.connectionState = {
      status: 'disconnected' as ConnectionStatus,
      isConnected: false,
      isConnecting: false,
      reconnectAttempts: 0,
    };

    // Auto-connect if enabled
    if (this.config.autoConnect) {
      this.connect().catch((error) => {
        this.log('Auto-connect failed:', error);
        this.emit(ClientEvent.ERROR, SogniError.fromError(error, 'AUTO_CONNECT_FAILED').toErrorData());
      });
    }
  }

  /**
   * Connect to Sogni Supernet
   */
  async connect(): Promise<void> {
    if (this.connectionState.isConnected) {
      this.log('Already connected');
      return;
    }

    if (this.connectionState.isConnecting) {
      this.log('Connection already in progress');
      await waitFor(() => this.connectionState.isConnected, {
        timeout: 30000,
        timeoutMessage: 'Connection timeout',
      });
      return;
    }

    this.updateConnectionState({ status: 'connecting' as ConnectionStatus, isConnecting: true });

    try {
      this.log('Creating Sogni client...');

      if (this.config.allowInsecureTLS) {
        acquireTlsSetting(this);
        this.log('TLS verification disabled for active client connection');
      }

      const clientConfig = {
        appId: this.config.appId,
        network: this.config.network,
        authType: this.config.authType,
        apiKey: this.config.apiKey,
        appSource: this.config.appSource,
        attribution: this.config.attribution,
        testnet: this.config.testnet,
        socketEndpoint: this.config.socketEndpoint,
        restEndpoint: this.config.restEndpoint,
        disableSocket: this.config.disableSocket,
        multiInstance: this.config.multiInstance,
        savedUploads: this.config.savedUploads,
      } as Parameters<typeof SogniClient.createInstance>[0] & {
        appSource?: string;
        attribution?: SogniAttributionConfig;
      };

      // Create client instance with auth type
      this.client = await SogniClient.createInstance(clientConfig);
      const onTakeover = this.config.onConnectionTakeover;
      if (onTakeover) {
        this.client.apiClient.on('disconnected', ({ code }) => {
          if (code === 4015) onTakeover();
        });
      }

      // Authentication depends on authType
      if (this.config.authType === 'cookies') {
        this.log('Checking authentication via cookies...');

        // For cookie auth, check if already authenticated
        const isAuthenticated = await this.client.checkAuth();

        if (!isAuthenticated) {
          // If not authenticated via cookies and credentials provided, try login
          if (this.config.username && this.config.password) {
            this.log('Cookie auth failed, attempting login with credentials...');
            await this.client.account.login(this.config.username, this.config.password);
          } else {
            throw new SogniAuthenticationError(
              'Cookie authentication failed and no credentials provided',
              undefined
            );
          }
        }
      } else if (this.config.authType === 'apiKey') {
        this.log('Using API key authentication...');
      } else {
        this.log('Logging in with credentials...');

        // Token auth - login with username/password
        await this.client.account.login(this.config.username, this.config.password);
      }

      this.log('Waiting for models...');

      // Wait for models to be available
      await this.client.projects.waitForModels();

      this.log('Connected successfully');

      this.updateConnectionState({
        status: 'connected' as ConnectionStatus,
        isConnected: true,
        isConnecting: false,
        reconnectAttempts: 0,
        connectedAt: new Date(),
      });

      this.emit(ClientEvent.CONNECTED);

      // Set up event listeners
      this.setupEventListeners();

    } catch (error) {
      this.log('Connection failed:', error);
      // A failed client must not linger: it would keep its socket and fight the
      // next attempt's client over the same app id.
      this.discardFailedClient();

      const sogniError = error instanceof Error && error.message.includes('auth')
        ? new SogniAuthenticationError('Authentication failed', undefined, error as Error)
        : new SogniConnectionError('Failed to connect to Sogni Supernet', undefined, error as Error);

      this.updateConnectionState({
        status: 'failed' as ConnectionStatus,
        isConnected: false,
        isConnecting: false,
        lastError: sogniError.toErrorData(),
      });

      this.emit(ClientEvent.ERROR, sogniError.toErrorData());

      // Attempt reconnection if enabled
      if (this.config.reconnect && !this.isReconnecting) {
        this.scheduleReconnect(error);
      }

      throw sogniError;
    }
  }

  /**
   * Disconnect from Sogni Supernet
   */
  async disconnect(): Promise<void> {
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }

    this.isReconnecting = false;

    if (this.client) {
      try {
        if (this.projectEventHandler) {
          this.client.projects.off('project', this.projectEventHandler);
        }
        if (this.jobEventHandler) {
          this.client.projects.off('job', this.jobEventHandler);
        }
        if (this.chatTokenEventHandler) {
          this.client.chat.off('token', this.chatTokenEventHandler);
        }
        if (this.chatCompletedEventHandler) {
          this.client.chat.off('completed', this.chatCompletedEventHandler);
        }
        if (this.chatErrorEventHandler) {
          this.client.chat.off('error', this.chatErrorEventHandler);
        }
        if (this.chatJobStateEventHandler) {
          this.client.chat.off('jobState', this.chatJobStateEventHandler);
        }
        if (this.chatModelsUpdatedEventHandler) {
          this.client.chat.off('modelsUpdated', this.chatModelsUpdatedEventHandler);
        }

        if (typeof this.client.dispose === 'function') {
          this.client.dispose();
          this.log('SDK client disposed');
        } else if (this.client.apiClient && this.client.apiClient.socket) {
          // Fallback for older SDKs without dispose()
          this.client.apiClient.socket.disconnect();
          this.log('WebSocket disconnected');
        }
      } catch (error) {
        this.log('Error disconnecting WebSocket:', error);
      }
      this.client = null;
    }
    this.projectEtaSeconds.clear();
    releaseTlsSetting(this);

    this.updateConnectionState({
      status: 'disconnected' as ConnectionStatus,
      isConnected: false,
      isConnecting: false,
    });

    this.emit(ClientEvent.DISCONNECTED);
    this.log('Disconnected');
  }

  /**
   * Dispose this wrapper instance and release all listeners/resources.
   * The wrapper should not be reused after calling this method.
   */
  async dispose(): Promise<void> {
    await this.disconnect();
    this.removeAllListeners();
  }

  /**
   * Check if client is connected
   */
  isConnected(): boolean {
    return this.connectionState.isConnected && this.client !== null;
  }

  /**
   * Get connection state
   */
  getConnectionState(): ConnectionState {
    return { ...this.connectionState };
  }

  /**
   * Get available models
   */
  async getAvailableModels(options: GetModelsOptions = {}): Promise<ModelInfo[]> {
    await this.ensureConnected();

    let models = this.client!.projects.availableModels;

    if (options.excludeExplicitOnlyModels) {
      models = models.filter((model) => !EXPLICIT_ONLY_MODEL_IDS.has(model.id));
    }

    // Filter by network if specified
    if (options.network) {
      // Note: Sogni SDK doesn't expose network per model, so we return all
      // This is a limitation of the underlying SDK
    }

    // Filter by minimum workers
    if (options.minWorkers !== undefined) {
      models = models.filter((m) => m.workerCount >= options.minWorkers!);
    }

    // Sort by worker count
    if (options.sortByWorkers) {
      models = [...models].sort((a, b) => b.workerCount - a.workerCount);
    }

    // Convert to ModelInfo format
    return models.map((model) => ({
      ...model,
      isAvailable: model.workerCount > 0,
      recommendedSettings: this.getRecommendedSettings(model.id),
    }));
  }

  /**
   * Get model by ID
   */
  async getModel(modelId: string): Promise<ModelInfo> {
    const models = await this.getAvailableModels();
    const model = models.find((m) => m.id === modelId);

    if (!model) {
      throw new SogniModelNotFoundError(modelId);
    }

    return model;
  }

  /**
   * Get the most popular model (highest worker count), skipping opt-in models
   * that run only when named. Use getModel(id) to select one of those.
   */
  async getMostPopularModel(): Promise<ModelInfo> {
    const models = await this.getAvailableModels({ sortByWorkers: true, excludeExplicitOnlyModels: true });
    
    if (models.length === 0) {
      throw new SogniError('No models available', 'NO_MODELS_AVAILABLE');
    }

    return models[0];
  }

  /**
   * Get available chat/LLM models
   */
  async getAvailableChatModels(): Promise<Record<string, LLMModelInfo>> {
    await this.ensureConnected();
    return this.client!.chat.models;
  }

  /**
   * Wait for chat/LLM models from the network
   */
  async waitForChatModels(timeout: number = 10000): Promise<Record<string, LLMModelInfo>> {
    await this.ensureConnected();
    return this.client!.chat.waitForModels(timeout);
  }

  /**
   * Estimate chat completion cost
   */
  async estimateChatCost(params: {
    model: string;
    messages: ChatMessage[];
    max_tokens?: number;
    tokenType?: 'sogni' | 'spark';
  }): Promise<LLMCostEstimation> {
    await this.ensureConnected();
    return this.client!.chat.estimateCost(params);
  }

  /**
   * Create a chat completion request
   */
  async createChatCompletion(
    params: ChatCompletionParams & { stream: true }
  ): Promise<ChatStream>;
  async createChatCompletion(
    params: ChatCompletionParams & { stream?: false }
  ): Promise<ChatCompletionResult>;
  async createChatCompletion(
    params: ChatCompletionParams
  ): Promise<ChatStream | ChatCompletionResult> {
    await this.ensureConnected();
    return this.client!.chat.completions.create(params as any) as Promise<ChatStream | ChatCompletionResult>;
  }

  /**
   * Start a creative workflow via the SDK creative workflows API
   */
  async startCreativeWorkflow(
    params: StartCreativeWorkflowParams,
    options?: StartCreativeWorkflowOptions
  ): Promise<CreativeWorkflowRecord> {
    await this.ensureConnected();
    return this.client!.workflows.start(params, options);
  }

  /**
   * List creative workflows
   */
  async listCreativeWorkflows(
    options?: ListCreativeWorkflowOptions
  ): Promise<CreativeWorkflowRecord[]> {
    await this.ensureConnected();
    return this.client!.workflows.list(options);
  }

  /**
   * Get a creative workflow by ID
   */
  async getCreativeWorkflow(workflowId: string): Promise<CreativeWorkflowRecord> {
    await this.ensureConnected();
    return this.client!.workflows.get(workflowId);
  }

  /**
   * Get historic events for a creative workflow
   */
  async getCreativeWorkflowEvents(workflowId: string): Promise<CreativeWorkflowEvent[]> {
    await this.ensureConnected();
    return this.client!.workflows.events(workflowId);
  }

  /**
   * Cancel a creative workflow
   */
  async cancelCreativeWorkflow(workflowId: string): Promise<CreativeWorkflowRecord> {
    await this.ensureConnected();
    return this.client!.workflows.cancel(workflowId);
  }

  /**
   * Stream creative workflow SSE events
   */
  async streamCreativeWorkflowEvents(
    workflowId: string,
    options?: StreamCreativeWorkflowEventsOptions
  ): Promise<AsyncIterableIterator<CreativeWorkflowSseEvent>> {
    await this.ensureConnected();
    return this.client!.workflows.streamEvents(workflowId, options);
  }

  /**
   * Get account balance
   */
  async getBalance(): Promise<BalanceInfo> {
    await this.ensureConnected();

    // Use the correct refreshBalance() method from the account API
    const balances = await this.client!.account.refreshBalance();

    // The refreshBalance() method returns a Balances object with sogni and spark properties
    // Each contains multiple balance fields - we'll use the 'net' balance which represents
    // the actual available balance (settled + credit - debit)
    return {
      sogni: parseFloat(balances.sogni.net) || 0,
      spark: parseFloat(balances.spark.net) || 0,
      premiumSpark: parseFloat(balances.spark.premiumCredit),
      lastUpdated: new Date(),
    };
  }

  /**
   * Fetch the authenticated account's subscription entitlement snapshot from
   * the server (Sogni Unlimited / Unlimited Pro). When no subscription exists,
   * the snapshot has `active: false` and `status: 'none'`.
   *
   * Also refreshes the cached `subscription` returned by getAccountInfo().
   */
  async getSubscriptionStatus(): Promise<SubscriptionEntitlementSnapshot> {
    await this.ensureConnected();

    try {
      return await this.client!.account.getSubscriptionStatus();
    } catch (error) {
      throw SogniError.fromError(error, 'GET_SUBSCRIPTION_STATUS_FAILED');
    }
  }

  /**
   * Identity and entitlement snapshot for the authenticated account
   * (username, wallet, network, cached subscription). Reads locally cached
   * account state — call getSubscriptionStatus() first when a
   * server-authoritative entitlement answer is required.
   */
  async getAccountInfo(): Promise<AccountInfo> {
    await this.ensureConnected();

    const account = this.client!.account.currentAccount;
    return {
      username: account?.username,
      email: account?.email,
      walletAddress: account?.walletAddress,
      network: account?.network ?? null,
      isUnlimited: account?.isUnlimited ?? false,
      subscription: account?.subscription,
    };
  }

  /**
   * Get size presets for a model
   */
  async getSizePresets(network: 'fast' | 'relaxed', modelId: string): Promise<SizePreset[]> {
    await this.ensureConnected();

    try {
      const presets = await this.client!.projects.getSizePresets(network, modelId);
      return presets as SizePreset[];
    } catch (error) {
      throw SogniError.fromError(error, 'GET_SIZE_PRESETS_FAILED');
    }
  }

  /**
   * Estimate video project cost
   */
  async estimateVideoCost(params: VideoCostEstimateParams): Promise<CostEstimate> {
    await this.ensureConnected();

    if (!params.modelId || typeof params.modelId !== 'string') {
      throw new SogniValidationError('Model ID is required and must be a string');
    }
    if (typeof params.width !== 'number' || typeof params.height !== 'number') {
      throw new SogniValidationError('Width and height are required and must be numbers');
    }
    if (params.fps !== undefined && (typeof params.fps !== 'number' || params.fps <= 0)) {
      throw new SogniValidationError('FPS must be a positive number');
    }
    if (params.steps !== undefined && (typeof params.steps !== 'number' || params.steps <= 0)) {
      throw new SogniValidationError('Steps must be a positive number');
    }
    if (
      params.referenceImageCount !== undefined &&
      (!Number.isInteger(params.referenceImageCount) || params.referenceImageCount < 0)
    ) {
      throw new SogniValidationError('Reference image count must be a non-negative integer');
    }
    // MiniMax H3 keyframes are priced by count (two included). The SDK floors
    // and ignores out-of-range counts, which would quote a different job.
    const keyframeCount =
      params.keyframeCount ?? (Array.isArray(params.keyframes) ? params.keyframes.length : undefined);
    if (
      keyframeCount !== undefined &&
      (!Number.isInteger(keyframeCount) || keyframeCount < 0 || keyframeCount > MINIMAX_H3_MAX_KEYFRAMES)
    ) {
      throw new SogniValidationError(
        `Keyframe count must be a whole number from 0 to ${MINIMAX_H3_MAX_KEYFRAMES}; got ${String(keyframeCount)}`
      );
    }

    const tokenType = params.tokenType || 'spark';
    const numberOfMedia = params.numberOfMedia || 1;
    const pixverse = resolvePixverseVideoModelId(params.modelId);
    if (pixverse) {
      const issue = pixverseArgumentError({ ...params });
      if (issue) throw new SogniValidationError(issue);
      const seconds = params.referenceVideoDurationSeconds;
      const inputs = (params.referenceVideoUrls?.length ?? 0) + Number(Boolean(params.referenceVideo));
      const count = params.referenceVideoCount ?? inputs;
      if (!Number.isInteger(count) || count < inputs) {
        throw new SogniValidationError('PixVerse V7 requires an accurate reference video count.');
      }
      if ((params.hasVideoInput || count || seconds !== undefined)
        && (seconds === undefined || !Number.isFinite(seconds) || seconds < 3 * Math.max(count, 1) || seconds > 30)) {
        throw new SogniValidationError('PixVerse V7 estimates require 3-30 seconds per reference video and at most 30 seconds combined.');
      }
    }
    const fps = this.getVideoFps(params.modelId, params.fps);

    let duration = params.duration;
    if (duration === undefined || duration === null) {
      if (params.frames !== undefined && params.frames > 0) {
        const durationFps = this.getVideoGenerationFps(params.modelId, fps);
        duration = Math.max(1, Math.round((params.frames - 1) / durationFps));
      } else {
        duration = pixverse ? 5 : this.getVideoDurationBounds(params.modelId).min;
      }
    }

    const { min: minDuration, max: maxDuration } = this.getVideoDurationBounds(params.modelId);
    if (duration < minDuration || duration > maxDuration) {
      // H3's 362/24s ceiling prints as 15.083; integer bounds print unchanged.
      throw new SogniValidationError(
        `Duration must be between ${minDuration} and ${Number(maxDuration.toFixed(3))} seconds`
      );
    }

    const frames =
      params.frames !== undefined
        ? params.frames
        : this.calculateVideoFrames(params.modelId, duration, fps);

    const { modelId, referenceTaskType, ...estimateParams } = params;
    return this.client!.projects.estimateVideoCost({
      ...estimateParams,
      ...(referenceTaskType ? { referenceTaskType } : {}),
      tokenType,
      model: pixverse ?? modelId,
      ...(pixverse && params.referenceVideoDurationSeconds !== undefined
        ? { hasVideoInput: true, referenceVideoDurationSeconds: Math.ceil(params.referenceVideoDurationSeconds) } : {}),
      width: params.width,
      height: params.height,
      duration,
      frames,
      fps,
      ...(!pixverse ? { steps: params.steps } : {}),
      numberOfMedia,
    } as Parameters<SogniClient['projects']['estimateVideoCost']>[0]);
  }

  /**
   * Estimate audio project cost
   */
  async estimateAudioCost(params: AudioCostEstimateParams): Promise<CostEstimate> {
    await this.ensureConnected();

    if (!params.modelId || typeof params.modelId !== 'string') {
      throw new SogniValidationError('Model ID is required and must be a string');
    }
    if (typeof params.duration !== 'number' || params.duration < 10 || params.duration > 600) {
      throw new SogniValidationError('Duration is required and must be between 10 and 600 seconds');
    }
    if (typeof params.steps !== 'number' || params.steps <= 0) {
      throw new SogniValidationError('Steps is required and must be a positive number');
    }

    const tokenType = params.tokenType || 'spark';
    const numberOfMedia = params.numberOfMedia || 1;

    return this.client!.projects.estimateAudioCost({
      tokenType,
      model: params.modelId,
      duration: params.duration,
      steps: params.steps,
      numberOfMedia,
      ...(params.network !== undefined ? { network: params.network } : {}),
      ...(params.billingMode !== undefined ? { billingMode: params.billingMode } : {}),
      ...(params.priorityMode !== undefined ? { priorityMode: params.priorityMode } : {}),
    });
  }

  /**
   * Create a project and optionally wait for completion
   */
  async createProject(config: ProjectConfig): Promise<ProjectResult> {
    await this.ensureConnected();

    // Prepare config (video asset normalization, etc.)
    const preparedConfig = await this.prepareProjectConfig(config);

    // Validate project configuration
    validateProjectConfig(preparedConfig);

    const {
      waitForCompletion = true,
      timeout = this.config.timeout,
      onProgress,
      onJobCompleted,
      onJobFailed,
      autoResizeVideoAssets: _autoResizeVideoAssets,
      ...projectParams
    } = preparedConfig;

    // Once Sogni has accepted the project, any later failure carries its id so
    // nothing resubmits it (it may still be rendering).
    let createdProjectId: string | undefined;

    try {
      this.log('Creating project with config:', this.sanitizeConfig(preparedConfig));

      // Prepare project params with defaults for required SDK fields
      const sdkParams = {
        ...projectParams,
        tokenType: projectParams.tokenType || 'spark',
        network: projectParams.network || 'fast',
      };

      // Create the project
      const project = await this.client!.projects.create(sdkParams);
      createdProjectId = project.id;

      this.emit(ClientEvent.PROJECT_CREATED, project);

      // Set up event listeners for this project
      const totalJobs = projectParams.numberOfMedia || 1;
      let completedJobCount = 0;
      let failedJobCount = 0;

      project.on('progress', (progress: number) => {
        let safeProgress = Number.isFinite(progress) ? progress : 0;
        if (!Number.isFinite(progress)) {
          this.log('Received non-finite progress value, coercing to 0:', progress);
        }
        if (safeProgress < 0) safeProgress = 0;
        if (safeProgress > 100) safeProgress = 100;

        const progressData: ProjectProgress = {
          projectId: project.id,
          percentage: safeProgress,
          completedJobs: completedJobCount,
          totalJobs,
        };
        const etaSeconds = this.projectEtaSeconds.get(project.id);
        if (etaSeconds !== undefined) {
          progressData.estimatedTimeRemaining = etaSeconds * 1000;
        }

        if (onProgress) {
          onProgress(progressData);
        }

        this.emit(ClientEvent.PROJECT_PROGRESS, progressData);
      });

      // Always set up job event listeners to emit wrapper events
      project.on('jobCompleted', (job: Job) => {
        completedJobCount++;

        const jobData: JobCompletedData = {
          projectId: project.id,
          job,
          jobIndex: completedJobCount - 1,
          totalJobs,
        };

        // Add appropriate URL based on project type
        if (isImageProjectConfig(preparedConfig)) {
          jobData.imageUrl = job.resultUrl || undefined;
        } else if (isVideoProjectConfig(preparedConfig)) {
          jobData.videoUrl = job.resultUrl || undefined;
          jobData.lastFrameUrl = job.lastFrameUrl || undefined;
        } else if (isAudioProjectConfig(preparedConfig)) {
          jobData.audioUrl = job.resultUrl || undefined;
        }

        // Emit wrapper event
        this.emit(ClientEvent.JOB_COMPLETED, jobData);

        // Call user callback if provided
        if (onJobCompleted) {
          onJobCompleted(job);
        }
      });

      project.on('jobFailed', (job: Job) => {
        failedJobCount++;

        const jobData: JobFailedData = {
          projectId: project.id,
          job,
          error: job.error?.message || 'Job failed',
          jobIndex: failedJobCount - 1,
          totalJobs,
        };

        // Emit wrapper event
        this.emit(ClientEvent.JOB_FAILED, jobData);

        // Call user callback if provided
        if (onJobFailed) {
          onJobFailed(job);
        }
      });

      // If not waiting for completion, return immediately
      if (!waitForCompletion) {
        return {
          project,
          completed: false,
        };
      }

      // Wait for completion with timeout
      this.log('Waiting for project completion...');

      const mediaUrls = await this.withTimeout(project.waitForCompletion(), timeout);

      this.log('Project completed successfully');

      // Prepare result based on project type
      const result: ProjectResult = {
        project,
        completed: true,
      };

      // Add appropriate URLs based on project type
      if (isImageProjectConfig(preparedConfig)) {
        result.imageUrls = mediaUrls;
      } else if (isVideoProjectConfig(preparedConfig)) {
        result.videoUrls = mediaUrls;
        const lastFrameUrls = project.jobs.map(job => job.lastFrameUrl).filter((url): url is string => !!url);
        if (lastFrameUrls.length) result.lastFrameUrls = lastFrameUrls;
      } else if (isAudioProjectConfig(preparedConfig)) {
        result.audioUrls = mediaUrls;
      }

      this.emit(ClientEvent.PROJECT_COMPLETED, result);

      return result;

    } catch (error) {
      this.log('Project failed:', error);
      
      let projectError: SogniError;
      const consentPayload = modelConsentRequiredPayloadFromError(error);
      const notYetAvailablePayload = consentPayload ? null : modelNotYetAvailablePayloadFromError(error);
      if (error instanceof SogniModelConsentRequiredError || error instanceof SogniModelNotYetAvailableError) {
        projectError = error;
      } else if (consentPayload) {
        // 4103: the account has not accepted the model's one-time likeness and
        // consent agreement. Surface it typed so callers ask the user to accept
        // it in the Sogni app instead of retrying.
        projectError = new SogniModelConsentRequiredError(
          consentPayload,
          error instanceof Error ? error : undefined,
        );
      } else if (notYetAvailablePayload) {
        // 4104: the network holds this model. Keep the socket's message, which
        // names models to try instead; retrying cannot succeed.
        projectError = new SogniModelNotYetAvailableError(
          notYetAvailablePayload,
          error instanceof Error ? error : undefined,
        );
      } else if (error instanceof SogniTimeoutError || error instanceof SogniProjectError) {
        projectError = error;
      } else if (error instanceof SogniError) {
        projectError = new SogniProjectError(
          error.message || 'Project creation failed',
          {
            originalCode: error.code,
            originalStatusCode: error.statusCode,
            originalDetails: error.details,
          },
          error,
        );
      } else if (error instanceof Error) {
        projectError = new SogniProjectError(
          error.message || 'Project creation failed',
          undefined,
          error,
        );
      } else if (isErrorRecord(error)) {
        // project.waitForCompletion() rejects with the SDK's ErrorData
        // ({code, message}) for every job the socket fails. Keep its reason,
        // code and failure category; stringifying it produced "[object Object]".
        const sdkError = error as Partial<NonNullable<Project['error']>>;
        projectError = new SogniProjectError(
          errorMessageOf(error, 'Project creation failed'),
          {
            originalCode: error.code,
            originalDetails: error,
          },
        );
        projectError.vendorFailureCategory = sdkError.vendorFailureCategory;
      } else {
        projectError = new SogniProjectError(
          errorMessageOf(error, 'Project creation failed'),
        );
      }

      if (createdProjectId) projectError.projectId = createdProjectId;

      this.emit(ClientEvent.PROJECT_FAILED, projectError.toErrorData());

      throw projectError;
    }
  }

  /**
   * Create a project, retrying only failures that happened before Sogni accepted
   * it and are transient (network, 5xx, not yet connected). It never resubmits a
   * project that exists (a failure or wait timeout after projects.create()
   * carries `error.projectId`), never retries a refusal (4xx, socket refusal
   * codes, validation, balance, auth), and retries a 429 only when the server's
   * Retry-After is at most a minute, waiting that long.
   */
  async createProjectWithRetry(
    config: ProjectConfig,
    options: { maxAttempts?: number; retryDelay?: number } = {}
  ): Promise<ProjectResult> {
    const { maxAttempts = 3, retryDelay = 2000 } = options;

    return retry(
      () => this.createProject(config),
      {
        maxAttempts,
        initialDelay: retryDelay,
        // A consent refusal fails the same way until the user accepts the
        // agreement in the Sogni app, and a held model until the server makes
        // it available, so never retry either.
        shouldRetry: (error) =>
          !(error instanceof SogniModelConsentRequiredError)
          && !(error instanceof SogniModelNotYetAvailableError)
          && isRetryableProjectSubmitError(error),
        delayFor: (error, delay) => Math.max(delay, errorRetryAfterMs(error) ?? 0),
        onRetry: (attempt, error) => {
          this.log(`Retry attempt ${attempt} after error:`, error.message);
        },
      }
    );
  }

  /**
   * Convenience method to create an image project
   */
  async createImageProject(config: Omit<ImageProjectConfig, 'type'>): Promise<ProjectResult> {
    return this.createProject({
      ...config,
      type: 'image',
    } as ImageProjectConfig);
  }

  /**
   * Convenience method to create a video project
   */
  async createVideoProject(config: Omit<VideoProjectConfig, 'type'>): Promise<ProjectResult> {
    return this.createProject({
      ...config,
      type: 'video',
    } as VideoProjectConfig);
  }

  /**
   * Convenience method to create an audio project
   */
  async createAudioProject(config: Omit<AudioProjectConfig, 'type'>): Promise<ProjectResult> {
    return this.createProject({
      ...config,
      type: 'audio',
    } as AudioProjectConfig);
  }

  /**
   * Convenience method to create an image edit project (e.g., Qwen Image Edit)
   *
   * @example
   * ```typescript
   * const result = await client.createImageEditProject({
   *   modelId: 'qwen_image_edit_2511_fp8',
   *   positivePrompt: 'Transform the cat into a lion',
   *   contextImages: [imageBuffer],
   *   numberOfMedia: 1,
   * });
   * ```
   */
  async createImageEditProject(config: QwenImageEditConfig): Promise<ProjectResult> {
    // Model-specific context image limit validation
    const maxImages = getMaxContextImages(config.modelId);
    if (config.contextImages && config.contextImages.length > maxImages) {
      throw new SogniValidationError(
        `Model ${config.modelId} supports a maximum of ${maxImages} context images, got ${config.contextImages.length}`
      );
    }

    return this.createProject({
      ...config,
      type: 'image',
    } as ImageProjectConfig);
  }

  /**
   * Prepare project config (e.g., normalize video assets)
   */
  private async prepareProjectConfig(config: ProjectConfig): Promise<ProjectConfig> {
    if (!isVideoProjectConfig(config)) {
      return config;
    }

    // Keep the selected bucket and original inputs intact, including portrait and 2K frames.
    const pixverse = resolvePixverseVideoModelId(config.modelId);
    if (pixverse) {
      return {
        ...config,
        modelId: pixverse,
        fps: config.fps ?? 24,
        ...(config.frames === undefined && config.duration === undefined ? { duration: 5 } : {}),
      };
    }

    if (config.autoResizeVideoAssets === false) {
      return config;
    }

    // Video upscalers and video selection operate on the uploaded source. The server
    // derives their geometry from it; never apply a generation model's grid or
    // rewrite their reference media.
    if (isVideoUpscaleModelId(config.modelId) || isVideoSegmentationModel(config.modelId)) {
      return config;
    }

    const normalized: VideoProjectConfig = { ...config };
    // Two-stage jobs describe the base canvas, but re-encode the same image
    // for refinement at twice that size. Keep the detail needed by both stages.
    const referenceScale = isMinimaxH3TwoStageModelId(config.modelId) ? 2 : 1;

    // I2V/FLF inputs are canvas anchors and must stay dimensionally aligned with
    // the output. R2V inputs are loose conditioning references: their aspect
    // ratio must never replace the requested video canvas. URL-based loose
    // references are already ignored by this binary-media path; the explicit
    // model guard covers H3 and direct HappyHorse r2v callers that use a Buffer.
    const referenceImagesDefineCanvas = config.seedanceTaskType !== 'reference'
      && !config.referenceTaskType
      && !isLooseReferenceVideoModel(config.modelId);
    const hasReferenceImage = referenceImagesDefineCanvas
      && this.isProcessableMedia(config.referenceImage);
    const hasReferenceImageEnd = referenceImagesDefineCanvas
      && this.isProcessableMedia(config.referenceImageEnd);

    let baseKey: 'referenceImage' | 'referenceImageEnd' | null = null;
    if (hasReferenceImage) {
      baseKey = 'referenceImage';
    } else if (hasReferenceImageEnd) {
      baseKey = 'referenceImageEnd';
    }

    let baseBuffer: Buffer | null = null;
    if (baseKey) {
      baseBuffer = await this.mediaToBuffer(config[baseKey] as InputMedia);
    }

    let width = config.width;
    let height = config.height;

    // Wan 2.2 refuses any size over 1,048,576 pixels or with a side outside
    // 480-1536 (error 4101). A size the caller asked for is refused here, in
    // the network's own words, instead of being quietly shrunk; a size taken
    // from the reference image is fitted inside those limits below.
    if (config.width && config.height && isWanVideoModel(config.modelId)) {
      const refusal = getWan22VideoSizeRefusal(config.width, config.height);
      if (refusal) throw new SogniValidationError(refusal);
    }

    if ((!width || !height) && baseBuffer) {
      const meta = await this.getImageMetadata(baseBuffer);
      if (meta) {
        width = width || meta.width;
        height = height || meta.height;
      }
    }

    if (width && height) {
      const originalWidth = width;
      const originalHeight = height;
      const normalizedDims = this.normalizeVideoDimensions(width, height, config.modelId);
      if (normalizedDims.adjusted) {
        console.error(
          `[SogniClientWrapper] Adjusted video dimensions from ${originalWidth}x${originalHeight} to ${normalizedDims.width}x${normalizedDims.height} to meet ${config.modelId} video requirements.`
        );
      }
      width = normalizedDims.width;
      height = normalizedDims.height;
    }

    // Seedance reads only a ratio and a resolution band (by area) from the
    // canvas. Fitting the frame inside the requested box shrank the box whenever
    // the shapes differed: a portrait still at 1080p became 608x1080, which the
    // network bills and renders as 480p, and a 16:9 still in an 848x480 box became
    // 848x477, below the 480px the SDK accepted. The box takes the frame's shape
    // at the requested area instead, so the requested band holds.
    if (baseBuffer && width && height && (isSeedanceVideoModel(config.modelId) || this.isHappywanModel(config.modelId))) {
      const meta = await this.getImageMetadata(baseBuffer);
      if (meta?.width && meta?.height) {
        const area = width * height;
        const aspect = meta.width / meta.height;
        width = Math.round(Math.sqrt(area * aspect));
        height = Math.round(Math.sqrt(area / aspect));
      }
    }

    if (baseBuffer && width && height) {
      const baseFit: 'inside' | 'cover' =
        baseKey === 'referenceImageEnd' && !!config.referenceImage ? 'cover' : 'inside';
      const fittedBase = await this.resizeImageBuffer(
        baseBuffer, width * referenceScale, height * referenceScale, baseFit,
      );
      // `fit: inside` preserves the source aspect ratio, so Sharp may emit an
      // actual size that no longer follows the model's grid. For example,
      // fitting 1472x1024 inside H3's 1344x768 box yields 1104x768; 1104 is not
      // divisible by H3's required 32px step. Re-normalize the *actual* fitted
      // size and, only when needed, make a tiny center crop from the original
      // so the final reference and project dimensions are guaranteed valid.
      const fittedDims = this.normalizeVideoDimensions(
        fittedBase.width / referenceScale, fittedBase.height / referenceScale, config.modelId,
      );
      const resizedBase = fittedDims.adjusted
        ? await this.resizeImageBuffer(
          baseBuffer, fittedDims.width * referenceScale, fittedDims.height * referenceScale, 'cover',
        )
        : fittedBase;
      if (resizedBase.wasResized) {
        console.error(
          `[SogniClientWrapper] Resized ${baseKey} from ${resizedBase.originalWidth}x${resizedBase.originalHeight} to ${resizedBase.width}x${resizedBase.height} to meet video requirements.`
        );
      }
      width = resizedBase.width / referenceScale;
      height = resizedBase.height / referenceScale;
      if (baseKey === 'referenceImage') {
        normalized.referenceImage = resizedBase.buffer;
      } else if (baseKey === 'referenceImageEnd') {
        normalized.referenceImageEnd = resizedBase.buffer;
      }
    }

    if (width && height) {
      normalized.width = width;
      normalized.height = height;
    }

    // If both start and end images are provided, ensure end matches start dimensions
    if (config.referenceImage && config.referenceImageEnd && hasReferenceImageEnd && width && height && baseKey === 'referenceImage') {
      const endBuffer = await this.mediaToBuffer(config.referenceImageEnd as InputMedia);
      if (endBuffer) {
        const resizedEnd = await this.resizeImageBuffer(endBuffer, width * referenceScale, height * referenceScale, 'cover');
        if (resizedEnd.wasResized || resizedEnd.width !== width * referenceScale || resizedEnd.height !== height * referenceScale) {
          console.error(
            `[SogniClientWrapper] Resized referenceImageEnd from ${resizedEnd.originalWidth}x${resizedEnd.originalHeight} to ${resizedEnd.width}x${resizedEnd.height} to match referenceImage.`
          );
        }
        normalized.referenceImageEnd = resizedEnd.buffer;
      }
    }

    // MiniMax H3 keyframes are frames of this video, pinned at chosen times, so
    // each is cover-cropped to the canvas exactly like the closing frame (twice
    // the canvas on two-stage). That holds on Reference to Video too, where the
    // loose references never define the canvas but the keyframes are still
    // frames of it. Without a known canvas the images go through unchanged.
    if (Array.isArray(config.keyframes) && config.keyframes.length > 0 && width && height) {
      const canvasWidth = width * referenceScale;
      const canvasHeight = height * referenceScale;
      normalized.keyframes = await Promise.all(config.keyframes.map(async (keyframe, index) => {
        if (!this.isProcessableMedia(keyframe?.image)) return keyframe;
        const imageBuffer = await this.mediaToBuffer(keyframe.image);
        if (!imageBuffer) return keyframe;
        const resized = await this.resizeImageBuffer(imageBuffer, canvasWidth, canvasHeight, 'cover');
        if (resized.wasResized) {
          console.error(
            `[SogniClientWrapper] Resized keyframes[${index}].image from ${resized.originalWidth}x${resized.originalHeight} to ${resized.width}x${resized.height} to match the video canvas.`
          );
        }
        return { ...keyframe, image: resized.buffer };
      }));
    }

    return normalized;
  }

  private normalizeVideoDimensions(width: number, height: number, modelId?: string): {
    width: number;
    height: number;
    adjusted: boolean;
  } {
    // Model-family envelope (LTX-2.x runs 640–3840; the old blanket 1536 cap
    // silently downscaled every LTX-2.5 1080p request). Unknown models keep
    // the legacy 480–1536 envelope.
    const rules = getVideoDimensionRules(modelId);
    const minDimension = rules.minDimension;
    const maxDimension = rules.maxDimension;
    const dimensionMultiple = rules.dimensionMultiple;
    const maxPixels = rules.maxPixels;

    let targetWidth = width;
    let targetHeight = height;
    let adjusted = false;

    if (targetWidth > maxDimension || targetHeight > maxDimension) {
      const scaleFactor = Math.min(
        maxDimension / targetWidth,
        maxDimension / targetHeight
      );
      targetWidth = Math.floor(targetWidth * scaleFactor);
      targetHeight = Math.floor(targetHeight * scaleFactor);
      adjusted = true;
    }

    if (targetWidth < minDimension || targetHeight < minDimension) {
      const scaleFactor = Math.max(
        minDimension / targetWidth,
        minDimension / targetHeight
      );
      targetWidth = Math.floor(targetWidth * scaleFactor);
      targetHeight = Math.floor(targetHeight * scaleFactor);
      adjusted = true;

      if (targetWidth > maxDimension || targetHeight > maxDimension) {
        const downscaleFactor = Math.min(
          maxDimension / targetWidth,
          maxDimension / targetHeight
        );
        targetWidth = Math.floor(targetWidth * downscaleFactor);
        targetHeight = Math.floor(targetHeight * downscaleFactor);
      }
    }

    if (maxPixels && targetWidth * targetHeight > maxPixels) {
      const scaleFactor = Math.sqrt(maxPixels / (targetWidth * targetHeight));
      targetWidth = Math.floor(targetWidth * scaleFactor);
      targetHeight = Math.floor(targetHeight * scaleFactor);
      adjusted = true;
    }

    if (dimensionMultiple > 1) {
      const roundedWidth = Math.floor(targetWidth / dimensionMultiple) * dimensionMultiple;
      const roundedHeight = Math.floor(targetHeight / dimensionMultiple) * dimensionMultiple;

      if (roundedWidth !== targetWidth || roundedHeight !== targetHeight) {
        adjusted = true;
      }

      targetWidth = roundedWidth;
      targetHeight = roundedHeight;
    }

    if (targetWidth < minDimension) {
      targetWidth = Math.ceil(minDimension / dimensionMultiple) * dimensionMultiple;
      adjusted = true;
    }
    if (targetHeight < minDimension) {
      targetHeight = Math.ceil(minDimension / dimensionMultiple) * dimensionMultiple;
      adjusted = true;
    }

    return { width: targetWidth, height: targetHeight, adjusted };
  }

  private isProcessableMedia(media: InputMedia | undefined): media is Buffer | Blob {
    if (!media) return false;
    if (Buffer.isBuffer(media)) return true;
    return typeof Blob !== 'undefined' && media instanceof Blob;
  }

  private async mediaToBuffer(media: InputMedia): Promise<Buffer | null> {
    if (Buffer.isBuffer(media)) {
      return media;
    }
    if (typeof Blob !== 'undefined' && media instanceof Blob) {
      const arrayBuffer = await media.arrayBuffer();
      return Buffer.from(arrayBuffer);
    }
    return null;
  }

  private async getImageMetadata(buffer: Buffer): Promise<{ width: number; height: number } | null> {
    const sharp = await this.loadSharp();
    const meta = await sharp(buffer).metadata();
    if (!meta.width || !meta.height) {
      return null;
    }
    return { width: meta.width, height: meta.height };
  }

  private async resizeImageBuffer(
    buffer: Buffer,
    width: number,
    height: number,
    fit: 'inside' | 'cover'
  ): Promise<{ buffer: Buffer; width: number; height: number; wasResized: boolean; originalWidth: number; originalHeight: number }> {
    const sharp = await this.loadSharp();
    const meta = await sharp(buffer).metadata();
    const originalWidth = meta.width || width;
    const originalHeight = meta.height || height;

    if (meta.width === width && meta.height === height) {
      return { buffer, width: originalWidth, height: originalHeight, wasResized: false, originalWidth, originalHeight };
    }

    const resizedBuffer = await sharp(buffer)
      .resize(width, height, {
        fit,
        position: 'center',
        withoutEnlargement: false,
      })
      .toBuffer();

    const resizedMeta = await sharp(resizedBuffer).metadata();
    return {
      buffer: resizedBuffer,
      width: resizedMeta.width || width,
      height: resizedMeta.height || height,
      wasResized: true,
      originalWidth,
      originalHeight,
    };
  }

  private async loadSharp(): Promise<import('sharp').SharpConstructor> {
    const sharpModule = await import('sharp');
    return ((sharpModule as unknown as { default?: unknown }).default || sharpModule) as import('sharp').SharpConstructor;
  }

  /**
   * Ensure client is connected, connect if not
   */
  private async ensureConnected(): Promise<void> {
    if (!this.isConnected()) {
      await this.connect();
    }
  }

  /**
   * Set up event listeners on the underlying client
   */
  private setupEventListeners(): void {
    if (!this.client) return;

    if (!this.projectEventHandler) {
      this.projectEventHandler = (event: ProjectEvent) => {
        if (event.type === 'completed' || event.type === 'error') {
          this.projectEtaSeconds.delete(event.projectId);
        }
        this.emit(ClientEvent.PROJECT_EVENT, event);
      };
    }

    if (!this.jobEventHandler) {
      this.jobEventHandler = (event: JobEvent) => {
        if (event.type === 'jobETA') {
          this.projectEtaSeconds.set(event.projectId, event.etaSeconds);
        }
        this.emit(ClientEvent.JOB_EVENT, event);
      };
    }

    if (!this.chatTokenEventHandler) {
      this.chatTokenEventHandler = (chunk: ChatCompletionChunk) => {
        this.emit(ClientEvent.CHAT_TOKEN, chunk);
      };
    }

    if (!this.chatCompletedEventHandler) {
      this.chatCompletedEventHandler = (result: ChatCompletionResult) => {
        this.emit(ClientEvent.CHAT_COMPLETED, result);
      };
    }

    if (!this.chatErrorEventHandler) {
      this.chatErrorEventHandler = (error: ChatErrorData) => {
        this.emit(ClientEvent.CHAT_ERROR, error);
      };
    }

    if (!this.chatJobStateEventHandler) {
      this.chatJobStateEventHandler = (state: ChatJobStateEvent) => {
        this.emit(ClientEvent.CHAT_JOB_STATE, state);
      };
    }

    if (!this.chatModelsUpdatedEventHandler) {
      this.chatModelsUpdatedEventHandler = (models: Record<string, LLMModelInfo>) => {
        this.emit(ClientEvent.CHAT_MODELS_UPDATED, models);
      };
    }

    this.client.projects.on('project', this.projectEventHandler);
    this.client.projects.on('job', this.jobEventHandler);
    this.client.chat.on('token', this.chatTokenEventHandler);
    this.client.chat.on('completed', this.chatCompletedEventHandler);
    this.client.chat.on('error', this.chatErrorEventHandler);
    this.client.chat.on('jobState', this.chatJobStateEventHandler);
    this.client.chat.on('modelsUpdated', this.chatModelsUpdatedEventHandler);
  }

  /**
   * Dispose an SDK client whose connect failed, without touching wrapper state.
   */
  private discardFailedClient(): void {
    const client = this.client;
    this.client = null;
    releaseTlsSetting(this);
    if (!client) return;
    try {
      if (typeof client.dispose === 'function') {
        client.dispose();
      } else if (client.apiClient && client.apiClient.socket) {
        client.apiClient.socket.disconnect();
      }
    } catch (disposeError) {
      this.log('Error disposing the failed client:', disposeError);
    }
  }

  /**
   * Schedule another connect attempt after a failed one, or stop for good.
   * See reconnectDecision: refusals stop at once, a 429 waits for Retry-After,
   * everything else backs off exponentially with jitter up to a capped count.
   */
  private scheduleReconnect(error?: unknown): void {
    if (this.reconnectTimer) {
      return;
    }

    const attempt = this.connectionState.reconnectAttempts + 1;
    const decision = reconnectDecision(error, attempt, {
      baseMs: this.config.reconnectInterval,
      maxMs: this.config.maxReconnectInterval,
      maxAttempts: this.config.maxReconnectAttempts,
    });
    if (!decision.retry) {
      this.isReconnecting = false;
      const finalError = new SogniConnectionError(
        `Stopped reconnecting to Sogni: ${decision.reason}`,
        { reason: decision.reason, attempts: attempt - 1 },
        error instanceof Error ? error : undefined
      );
      this.updateConnectionState({ status: 'failed' as ConnectionStatus, lastError: finalError.toErrorData() });
      this.emit(ClientEvent.ERROR, finalError.toErrorData());
      return;
    }

    this.isReconnecting = true;
    this.updateConnectionState({
      status: 'reconnecting' as ConnectionStatus,
      reconnectAttempts: attempt,
    });

    this.emit(ClientEvent.RECONNECTING, this.connectionState.reconnectAttempts);

    this.reconnectTimer = setTimeout(async () => {
      this.reconnectTimer = null;

      try {
        await this.connect();
        this.isReconnecting = false;
        this.emit(ClientEvent.RECONNECTED);
      } catch (reconnectError) {
        this.log('Reconnection failed:', reconnectError);

        if (this.config.reconnect) {
          this.scheduleReconnect(reconnectError);
        } else {
          this.isReconnecting = false;
        }
      }
    }, decision.delayMs);
  }

  /**
   * Update connection state
   */
  private updateConnectionState(updates: Partial<ConnectionState>): void {
    this.connectionState = {
      ...this.connectionState,
      ...updates,
    };
  }

  /**
   * Await a promise with a timeout (clears the timer on settle)
   */
  private async withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
    let timeoutId: NodeJS.Timeout | null = null;

    const timeoutPromise = new Promise<T>((_, reject) => {
      timeoutId = setTimeout(() => {
        reject(new SogniTimeoutError(`Operation timed out after ${timeoutMs}ms`, timeoutMs));
      }, timeoutMs);
    });

    try {
      return await Promise.race([promise, timeoutPromise]);
    } finally {
      if (timeoutId) {
        clearTimeout(timeoutId);
      }
    }
  }

  /**
   * Get recommended settings for a model
   */
  private getRecommendedSettings(modelId: string): ModelInfo['recommendedSettings'] {
    if (
      modelId === 'krea2_identity_edit_v2' ||
      modelId === 'krea2_general_edit_v2' ||
      modelId === 'dark_beast_krea2_identity_edit_v2' ||
      modelId === 'dark_beast_krea2_general_edit_v2'
    ) {
      return { steps: 8, guidance: 1 };
    }
    if (modelId === 'ming_image_02_design_int8_convrot') {
      return { steps: 12, guidance: 1 };
    }
    if (modelId === 'moss_image_sft_dmd8_int8_convrot') {
      return { steps: 8, guidance: 1.0 };
    }
    if (modelId === 'moss_image_sft_int8_convrot' || modelId === 'moss_image_sft_int8_convrot_steppe_2x') {
      return { steps: 50, guidance: 3.0 };
    }
    if (resolvePixverseVideoModelId(modelId) || isSeedanceVideoModel(modelId) || this.isHappyHorseModel(modelId) || this.isHappywanModel(modelId)) {
      return { fps: 24 };
    }

    if (this.isWanModel(modelId)) {
      return { steps: modelId.includes('lightx2v') ? 4 : 20, fps: 16, frames: 81 };
    }

    if (this.isLtx2Model(modelId)) {
      return { steps: modelId.includes('distilled') ? 4 : 20, fps: 24, frames: 121 };
    }

    // Qwen Image Edit models
    if (modelId.includes('qwen_image_edit')) {
      if (modelId.includes('lightning')) {
        return { steps: 4, guidance: 1.0 };
      }
      return { steps: 20, guidance: 4.0 };
    }

    // FLUX 3 Image Klein: the worker tier's 16 steps at fixed guidance 1.
    if (modelId.startsWith('flux3_image_klein')) {
      return { steps: 16, guidance: 1.0 };
    }

    // Provide sensible defaults based on model type
    if (modelId.includes('flux')) {
      return { steps: 4, guidance: 3.5 };
    }
    if (modelId.includes('lightning') || modelId.includes('turbo') || modelId.includes('lcm')) {
      return { steps: 4, guidance: 1.0 };
    }
    if (modelId.includes('ace-step')) {
      return { steps: 20 };
    }
    return { steps: 20, guidance: 7.5 };
  }

  private isWanModel(modelId: string): boolean {
    return isWanVideoModel(modelId);
  }

  private isLtx2Model(modelId: string): boolean {
    return isLtxVideoModel(modelId);
  }

  private isHappyHorseModel(modelId: string): boolean {
    return isHappyHorseVideoModel(modelId);
  }

  private isWan3Model(modelId: string): boolean {
    return isRegisteredWan3VideoModelId(modelId);
  }

  private isHappywanModel(modelId: string): boolean {
    return isHappywanVideoModel(modelId);
  }

  private getVideoDurationBounds(modelId: string): { min: number; max: number } {
    if (resolvePixverseVideoModelId(modelId)) return { min: 3, max: 60 };
    if (this.isHappywanModel(modelId)) {
      return { min: 2, max: 45 };
    }
    if (this.isWan3Model(modelId)) {
      return { min: 2, max: 30 };
    }
    if (isSeedanceVideoModel(modelId)) {
      // Seedance 2.5 and 2.6 render up to 30s in a single call; the 2.0 family stops at 15s.
      return { min: 4, max: isSeedance25VideoModel(modelId) || isSeedance26VideoModel(modelId) ? 30 : 15 };
    }
    if (this.isHappyHorseModel(modelId)) {
      return { min: 3, max: 15 };
    }
    if (this.isLtx2Model(modelId)) {
      return { min: 1, max: 20 };
    }
    if (isMiniMaxH3VideoModel(modelId)) {
      // H3 renders up to 362 frames at a fixed 24fps (15.083s); the server
      // snaps shorter requests up to its 124-frame minimum.
      return { min: 1, max: MINIMAX_H3_MAX_FRAMES / MINIMAX_H3_FPS };
    }
    return { min: 1, max: 10 };
  }

  private getVideoGenerationFps(modelId: string, fps: number): number {
    if (this.isWanModel(modelId)) {
      return 16;
    }
    if (this.isWan3Model(modelId)) {
      return 30;
    }
    if (isSeedanceVideoModel(modelId) || this.isHappyHorseModel(modelId) || this.isHappywanModel(modelId)) {
      return 24;
    }
    return fps;
  }

  private getVideoFps(modelId: string, fps: number | undefined): number {
    if (this.isWan3Model(modelId)) {
      if (fps !== undefined && fps !== 30) {
        throw new SogniValidationError('Wan 3 video models require fps to be 30');
      }
      return 30;
    }

    if (isSeedanceVideoModel(modelId) || this.isHappyHorseModel(modelId) || this.isHappywanModel(modelId)) {
      if (fps !== undefined && fps !== 24) {
        throw new SogniValidationError(
          this.isHappywanModel(modelId)
            ? 'HappyWan video models require fps to be 24'
            : this.isHappyHorseModel(modelId)
              ? 'HappyHorse video models require fps to be 24'
              : 'Seedance video models require fps to be 24',
        );
      }
      return 24;
    }

    if (fps === undefined) {
      return this.isWanModel(modelId) ? 16 : 24;
    }

    return fps;
  }

  private calculateVideoFrames(modelId: string, duration: number, fps: number): number {
    if (this.isWanModel(modelId)) {
      return Math.round(duration * 16) + 1;
    }

    if (this.isWan3Model(modelId)) {
      return Math.round(duration * 30) + 1;
    }

    if (isSeedanceVideoModel(modelId) || this.isHappyHorseModel(modelId) || this.isHappywanModel(modelId)) {
      return Math.round(duration * 24) + 1;
    }

    let frames = Math.round(duration * fps) + 1;
    if (this.isLtx2Model(modelId)) {
      const n = Math.round((frames - 1) / LTX2_FRAME_STEP);
      frames = n * LTX2_FRAME_STEP + 1;
    }
    return frames;
  }

  /**
   * Sanitize configuration for logging
   */
  private sanitizeConfig(config: unknown): unknown {
    return redactPayload(prepareConfigForRedaction(config));
  }

  /**
   * Log debug messages
   */
  private log(...args: any[]): void {
    if (this.config.debug) {
      console.log('[SogniClientWrapper]', ...args);
    }
  }

  /**
   * Type-safe event listener
   */
  on<E extends ClientEvent>(event: E, listener: ClientEventCallbacks[E]): this {
    return super.on(event, listener);
  }

  /**
   * Type-safe event emitter
   */
  emit<E extends ClientEvent>(event: E, ...args: Parameters<ClientEventCallbacks[E]>): boolean {
    return super.emit(event, ...args);
  }
}
