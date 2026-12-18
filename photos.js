/* deskshelf 真实照片和标注位置。
   这里写了照片的桌搭，首页卡片和详情页就用照片；没写的继续用线稿。
   一条记录长这样（mark.html 标注小工具会直接生成，复制过来粘到下面的大括号里就行）：

   'white-oak-minimal': {
     photos: [
       { src: 'photos/white-oak-minimal/1.webp', w: 1600, h: 1067, label: '全景' },
       { src: 'photos/white-oak-minimal/2.webp', w: 1600, h: 1200, label: '桌面俯拍' }
     ],
     post: 'https://...',   // 博主原帖链接，可省；写了以后「查看原帖」会跳过去
     spots: {               // 同款清单里每件物品在第一张照片上的位置，单位是照片宽高的百分比
       '白橡木升降桌 160 × 70': [48.2, 71.5],
       '27 英寸 4K 显示器': [50.1, 33.8]
     }
   },

   照片放在 photos/桌搭的 slug/ 下面。只收博主授权过的照片。 */
window.DESKSHELF_PHOTOS = {
};
