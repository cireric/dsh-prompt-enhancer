import { createHmac, randomBytes } from "node:crypto";
import type { SkillDescriptor } from "../types.ts";
import { exportSkill, skillFilePath, skillFileVersion } from "./skills.ts";
import { promptContentVersion, recordSkillExport } from "./store.ts";

const conflictKey = randomBytes(32);

export class SkillExportError extends Error {
  readonly kind: "conflict" | "invalid";
  readonly conflict?: { name: string; token: string };

  constructor(kind: SkillExportError["kind"], message: string, conflict?: SkillExportError["conflict"]) {
    super(message);
    this.kind = kind;
    this.conflict = conflict;
  }
}

/** 确认与写盘都在归属事务内执行；任何拒绝都必须抛出，让 store 回滚归属。 */
export function exportPromptAsSkill(input: {
  promptId: string;
  name?: string;
  descriptor?: SkillDescriptor;
  conflictToken?: string;
}) {
  const { promptId, descriptor, conflictToken } = input;
  const candidate = input.name ?? descriptor?.name ?? "";
  const updated = recordSkillExport(promptId, candidate, ({ prompt, name, owned, competingClaims }) => {
    const file = skillFileVersion(name);
    const conflicts = competingClaims.length > 0 || (!owned && file !== undefined);
    if (conflicts) {
      const state = [prompt.id, promptContentVersion(prompt), prompt.skillName, prompt.skillExportedAt,
        name, descriptor, competingClaims, file];
      const token = createHmac("sha256", conflictKey).update(JSON.stringify(state)).digest("hex");
      if (conflictToken !== token) {
        const message = conflictToken === undefined ? "同名技能覆盖需要确认" : "技能冲突已变化，请重新发起导出";
        throw new SkillExportError("conflict", message, { name, token });
      }
    } else if (conflictToken !== undefined) {
      throw new SkillExportError("conflict", "技能冲突已变化，请重新发起导出");
    }
    const result = exportSkill({
      prompt, name, descriptor, ownerPromptId: owned ? prompt.id : undefined, conflictConfirmed: conflicts,
    });
    if (!result.ok) throw new SkillExportError(result.conflict ? "conflict" : "invalid", result.error ?? "导出失败");
  });
  return { name: updated.name, path: skillFilePath(updated.name), prompt: updated.prompt };
}
