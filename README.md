# 首世开局试玩

仓库根目录就是可启动的网页。点「新建游戏」，选上游、港镇或远岛，再认下当地的一户人家。确认两次往事，在十五岁清晨「应一声」后就能走动。名字、性别、样貌、往事可以回头改。想缩短创建流程，点「全凭天意」。

想看动作演出，选「上游」和「灶边的阿婆」。第一回接勺或挑担，第二回留双筷或缝袖口。确认后点「继续」可提前结束这段动作，减动和全凭天意直接显示结果。到清晨后再看看灶边、门口或自己的袖子。

## Google AI Studio

1. 在 [Build](https://aistudio.google.com/apps) 通过加号选 Import from GitHub，选择 [CyberShp/immortals](https://github.com/CyberShp/immortals) 的 main。
2. 载入现有应用（Load App）。如果工作区已经导入过这个仓库，用 GitHub 面板拉取最新版本。无需生成新工程、切换子目录或设置任何 API 密钥。
3. 应用由根目录的 package.json 启动。开发服务器为 Vite，监听 0.0.0.0 和环境变量 PORT 指定的端口，默认 3000。预览应直接出现云海、红帆和「新建游戏」。

若预览端口被占用，请先停掉重复启动的服务器。首次安装需要从 npm 获取依赖。图片、地图、人物和音效在本地提供，游戏不调用在线模型。AI Studio 是独立的编辑环境，已有本地存档不会随 GitHub 导入。

## 本地

建议 Node.js 22 LTS。根目录运行以下命令。

```sh
npm ci
npm run dev
```

用浏览器打开 [本地预览](http://localhost:3000)。也可以用 npm start 启动。两者任选其一。

- npm test 检查十二户、四十八个清晨、资质、输入状态和存档回滚。
- npm run build 生成静态 dist。npm run preview 预览产物。
- npm run offline 生成可单独复制的 output/开局试玩.html。双击即可开始。单文件模式建议固定使用同一个浏览器及文件路径。

点击物件看一句提示，再点确认。方向键移焦，回车确认，Esc 返回。进入清晨后可点地面、WASD 或方向键移动，E 与熟人互动。试错后能调整动作、放下或离开。回主菜单前自动保存，重要节点也可手动存档。存档在当前浏览器的本地存储中，读取存档可查看上一份备份。

## 范围与资料

- [进度和边界](STATUS.md)　[场景和实机操作](opening/play/README.md)　[开局方案](docs/opening.md)　[世界设计](docs/design/README.md)
- [主干整理前的完整快照](https://github.com/CyberShp/immortals/tree/archive/pre-opening-eb28c2f) 固定在 eb28c2f。旧网页原型、对应源码、素材、构建工具、测试、山村与村南吊桥独立样板及原始大图均可从该分支检出。当前主干只携带本次试玩需要的资源。
- 进入 [完整美术库](https://github.com/CyberShp/immortals/tree/eb28c2fe5ef0a087e00105dbcb23d48e10fb5727/art-source/jiudu) 查原始画风、物件与路网。在单独目录检出归档分支进行美术工坊复测，避免与当前轻量工程混用依赖。
在嵌入式预览禁用本地存储时，可以明确选择「临时试玩」。这样创建的存档仅在当前页面有效，刷新即清空。
