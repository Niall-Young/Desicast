import { useEffect, useState } from "react";
import { Tabs as TabsPrimitive } from "@base-ui/react/tabs";
import { Button } from "@/components/ui/button";
import { IconButton } from "@/components/ui/icon-button";
import { LinkButton } from "@/components/ui/link-button";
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
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <LinkButton
                color="link"
                aria-label="安装 CLI 到 PATH"
                title="将内置 desicast 命令软链到 PATH"
                aria-busy={busy === "install"}
                disabled={busy !== null}
                onClick={installCli}
              >
                {busy === "install"
                  ? "安装中…"
                  : info?.cliInstalled
                    ? "更新 CLI 软链"
                    : "安装 CLI 到 PATH"}
              </LinkButton>
              <LinkButton
                color="link"
                aria-label="检测 CLI 状态"
                title="按需执行 desicast status 检测命令与图库状态"
                aria-busy={busy === "check"}
                disabled={busy !== null}
                onClick={check}
              >
                {busy === "check" ? "检测中…" : "检测 CLI"}
              </LinkButton>
            </div>
          }
        >
          <Button kind="tonal" onClick={onClose}>
            取消
          </Button>
          <Button onClick={onClose}>确定</Button>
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
      ? "按需执行 CLI 检索、预览与导出图标，命令结束即退出，不常驻后台进程"
      : clientId === "claude"
        ? "安装零常驻 CLI 与 Skill 入口，在 Claude Code 中按需调用图标库"
        : "安装零常驻 CLI 与 Codex 插件，在 Codex 中直接检索、预览并导出图标";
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
  return (
    <TabsPrimitive.Root
      value={activeClient}
      onValueChange={setActiveClient}
      className="mcp-clients"
    >
      {inSettings ? (
        <div className="mcp-client-header">
          <div className="mcp-client-context">
            <h2>连接器</h2>
            <p className="mcp-client-description">{description(activeClient)}</p>
          </div>
          {onInstallCli && (
            <Button
              kind="tonal"
              size="sm"
              disabled={installingCli}
              onClick={onInstallCli}
            >
              {installingCli
                ? "安装中…"
                : info?.cliInstalled
                  ? "更新 CLI 软链"
                  : "安装 CLI 到 PATH"}
            </Button>
          )}
          {clientTabs}
        </div>
      ) : (
        <div className="mcp-dialog-client-header">{clientTabs}</div>
      )}
      {clients.map((client) => (
        <TabsPrimitive.Panel
          key={client.id}
          value={client.id}
          className="mcp-panel"
        >
          <div className="mcp-code">
            <div className="mcp-code-header">
              <span>
                {info?.cliInstalled
                  ? `Bash · 已检测到 ${info.cliPath}`
                  : "Bash · 零常驻按需 CLI"}
              </span>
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
              {info?.[client.field] ??
                (loadError ? "配置暂不可用" : "正在读取…")}
            </pre>
          </div>
        </TabsPrimitive.Panel>
      ))}
    </TabsPrimitive.Root>
  );
}
