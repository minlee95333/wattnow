// 동 외형(data/building-shell.glb, analysis/ifc_to_shell.py 출력) 읽기. three에 기대지 않는다(노드 테스트 가능).
// shortcut: 이 변환기가 쓰는 GLB 부분집합(float32 POSITION + uint32 인덱스, 변환 행렬 없음)만 읽는다. 다른 도구가 만든 GLB를 받게 되면 three의 GLTFLoader로 바꾼다.
export function parseShell(buf) {
  const dv = new DataView(buf);
  if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('GLB가 아니다');
  const jsonLen = dv.getUint32(12, true), bin = 20 + jsonLen + 8;
  const g = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, jsonLen)));
  const view = (i, T, per) => { const a = g.accessors[i], v = g.bufferViews[a.bufferView]; return new T(buf.slice(bin + v.byteOffset, bin + v.byteOffset + a.count * per * T.BYTES_PER_ELEMENT)); };
  return {
    ...g.asset.extras,
    parts: g.nodes.map((n) => { const p = g.meshes[n.mesh].primitives[0]; return { ...n.extras, positions: view(p.attributes.POSITION, Float32Array, 3), indices: view(p.indices, Uint32Array, 1) }; }),
  };
}
