import { useEffect, useState } from "react";
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { StatusIndicator } from "@/components/ui/status-indicator";
import {
  Modal,
  ModalContent,
  ModalHeader,
  ModalTitle,
  ModalBody,
  ModalFooter,
} from "@/components/ui/modal";
import { api, type CLIInfo } from "./api";
import { SegmentedIndicator } from "./SegmentedIndicator";
import close from "./design-assets/mcp-close.svg?url";
import chatgpt from "./design-assets/mcp-chatgpt.svg?url";
import claude from "./design-assets/mcp-claude.svg?url";
import other from "./design-assets/mcp-other.svg?url";
import copyIcon from "./design-assets/mcp-copy.svg?url";
import "./mcp-settings.css";

const clients = [
  {
    id: "codex",
    label: "Codex",
    icon: chatgpt,
    field: "codexCommand",
    copyLabel: "复制 Codex 接入命令",
  },
  {
    id: "claude",
    label: "Claude Code",
    icon: claude,
    field: "claudeCommand",
    copyLabel: "复制 Claude Code 接入命令",
  },
  {
    id: "other",
    label: "命令行",
    icon: other,
    field: "configuration",
    copyLabel: "复制 CLI 常用命令",
  },
] as const;

export function MCPSettings({
  onClose,
  onError,
  onNotice,
}: {
  onClose: () => void;
  onError: (error: unknown) => void;
  onNotice: (message: string) => void;
}) {
  const [info, setInfo] = useState<CLIInfo>();
  const [loadError, setLoadError] = useState("");
  const [busy, setBusy] = useState<"check" | "install" | null>(null);

  useEffect(() => {
    let active = true;
    api<CLIInfo>("cliInfo")
      .then((value) => {
        if (active) setInfo(value);
      })
      .catch((error) => {
        if (!active) return;
        setLoadError(error instanceof Error ? error.message : "读取配置失败");
        onError(error);
      });
    return () => {
      active = false;
    };
  }, []);

  async function check() {
    setBusy("check");
    try {
      const value = await api<{
        version: string;
        sourceCount: number;
        activeLibraryCount: number;
      }>("cliCheck");
      onNotice(
        `CLI 正常 · v${value.version} · ${value.sourceCount} 个来源 · ${value.activeLibraryCount} 个已启用图库`,
      );
    } catch (error) {
      onError(error);
    } finally {
      setBusy(null);
    }
  }

  async function installCli() {
    setBusy("install");
    try {
      const result = await api<{
        installed: { linkPath: string; inPath: boolean; binDir: string };
        info: CLIInfo;
      }>("installCli");
      setInfo(result.info);
      onNotice(
        result.installed.inPath
          ? `CLI 已安装到 ${result.installed.linkPath}`
          : `CLI 已软链到 ${result.installed.linkPath}，请将 ${result.installed.binDir} 加入 PATH`,
      );
    } catch (error) {
      onError(error);
    } finally {
      setBusy(null);
    }
  }

  const cliStatus = loadError
    ? "配置暂不可用"
    : !info
      ? "正在读取 CLI 状态"
      : !info.cliInstalled
        ? "未安装到 PATH"
        : info.cliInPath
          ? `已安装 · ${info.cliPath ?? "PATH"}`
          : `已软链 · 需将 ${info.recommendedDir} 加入 PATH`;

  return (
    <Modal
      open
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <ModalContent className="mcp-dialog">
        <ModalHeader showCloseButton={false}>
          <ModalTitle>CLI 与 Skill 配置</ModalTitle>
          <IconButton
            kind="plain"
            size="sm"
            aria-label="关闭 CLI 与 Skill 配置"
            onClick={onClose}
          >
            <img src={close} className="mcp-icon" alt="" />
          </IconButton>
        </ModalHeader>
        <ModalBody>
          <MCPClientPanel
            info={info}
            loadError={loadError}
            onError={onError}
            onNotice={onNotice}
          />
        </ModalBody>
        <ModalFooter
          additionItem={
            <StatusIndicator
              className="mcp-cli-status"
              color={
                loadError
                  ? "negative"
                  : info?.cliInstalled && info.cliInPath
                    ? "positive"
                    : "neutral"
              }
              title={info?.cliInstalled ? info.cliPath : undefined}
            >
              <span className="mcp-cli-status-text">{cliStatus}</span>
            </StatusIndicator>
          }
        >
          <Button
            kind="plain"
            title="按需执行 desicast status 检测命令与图库状态"
            loading={busy === "check"}
            disabled={busy !== null}
            onClick={check}
          >
            检测 CLI
          </Button>
          <Button
            title="将内置 desicast 命令软链到 PATH"
            loading={busy === "install"}
            disabled={busy !== null}
            onClick={installCli}
          >
            {info?.cliInstalled ? "更新 CLI 软链" : "安装 CLI 到 PATH"}
          </Button>
          <Button kind="tonal" onClick={onClose}>
            完成
          </Button>
        </ModalFooter>
      </ModalContent>
    </Modal>
  );
}

export function MCPClientPanel({
  info,
  loadError = "",
  onError,
  onNotice,
  onInstallCli,
  installingCli = false,
  descriptionPlacement = "beside-tabs",
}: {
  info?: CLIInfo;
  loadError?: string;
  onError: (error: unknown) => void;
  onNotice: (message: string) => void;
  onInstallCli?: () => void;
  installingCli?: boolean;
  descriptionPlacement?: "beside-tabs" | "above-tabs";
}) {
  const [activeClient, setActiveClient] = useState<string>("codex");
  const inSettings = descriptionPlacement === "above-tabs";
  const description = (clientId: string) =>
    clientId === "other"
      ? "在终端按需检索、预览与导出图标"
      : clientId === "claude"
        ? "在 Claude Code 中检索、预览并导出图标"
        : "在 Codex 中检索、预览并导出图标";
  const cliStatusDescription = !info
    ? loadError
      ? "状态读取失败"
      : "正在检测 CLI 状态…"
    : info.cliInstalled
      ? info.cliInPath
        ? `已安装至 ${info.cliPath}`
        : `已软链至 ${info.cliPath}，请将 ${info.recommendedDir} 加入 PATH`
      : "安装后可在终端直接使用 desicast 命令";
  const clientTabs = (
    <TabsPrimitive.List
      aria-label="接入方式"
      className="mcp-client-segmented segmented-motion"
    >
      <SegmentedIndicator />
      {clients.map((client) => (
        <TabsPrimitive.Tab key={client.id} value={client.id}>
          <img src={client.icon} className="mcp-icon" alt="" />
          {client.label}
        </TabsPrimitive.Tab>
      ))}
    </TabsPrimitive.List>
  );
  const panels = clients.map((client) => (
    <TabsPrimitive.Panel
      key={client.id}
      value={client.id}
      className="mcp-panel"
    >
      <div className="mcp-code">
        <div className="mcp-code-header">
          <span>Bash</span>
          <IconButton
            kind="plain"
            size="sm"
            aria-label={client.copyLabel}
            disabled={!info}
            onClick={async () => {
              try {
                await api("copy", info![client.field]);
                onNotice("接入命令已复制");
              } catch (error) {
                onError(error);
              }
            }}
          >
            <img src={copyIcon} className="mcp-icon" alt="" />
          </IconButton>
        </div>
        <pre>
          {info?.[client.field] ?? (loadError ? "配置暂不可用" : "正在读取…")}
        </pre>
      </div>
    </TabsPrimitive.Panel>
  ));
  if (inSettings) {
    return (
      <div className="settings-list">
        {onInstallCli && (
          <div className="settings-cell">
            <div>
              <p>命令行工具</p>
              <p className="settings-cell-description">
                {cliStatusDescription}
              </p>
            </div>
            <Button
              kind="tonal"
              loading={installingCli}
              disabled={installingCli}
              onClick={onInstallCli}
            >
              {info?.cliInstalled ? "更新软链" : "安装 CLI"}
            </Button>
          </div>
        )}
        <div className="settings-cell mcp-connector-cell">
          <TabsPrimitive.Root
            value={activeClient}
            onValueChange={setActiveClient}
            className="mcp-clients"
          >
            <div className="mcp-connector-row">
              <div>
                <p>接入命令</p>
                <p className="settings-cell-description">
                  {description(activeClient)}
                </p>
              </div>
              {clientTabs}
            </div>
            {panels}
          </TabsPrimitive.Root>
        </div>
      </div>
    );
  }
  return (
    <TabsPrimitive.Root
      value={activeClient}
      onValueChange={setActiveClient}
      className="mcp-clients"
    >
      <div className="mcp-dialog-client-header">{clientTabs}</div>
      {panels}
    </TabsPrimitive.Root>
  );
}
