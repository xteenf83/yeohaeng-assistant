export const places=[
 ['가고시마','일본','시로야마 전망대','사쿠라지마와 긴코만을 바라보며 산책할 수 있어요.','자연 전망','https://www.kagoshima-yokanavi.jp/ko/spot/10002'],
 ['제주','국내','성산일출봉','바다와 화산 지형을 함께 보는 코스예요.','자연 전망','https://www.visitjeju.net/kr/detail/view?contentsid=cont_000000000500349'],
 ['서울','국내','경복궁','궁궐 건축과 조선 역사를 살펴보세요.','역사','https://royal.khs.go.kr/ROYAL/contents/R707000000.do'],
 ['오사카','일본','오사카성','성곽과 주변 공원을 함께 둘러보세요.','역사 자연','https://www.japan.travel/en/spot/1087/'],
 ['교토','일본','후시미 이나리 타이샤','도리이가 이어지는 산길을 걸으며 신사를 둘러보세요.','역사 자연','https://www.japan.travel/en/spot/1128/'],
 ['부산','국내','광안리 해수욕장','도시 해변과 광안대교 전망을 함께 즐길 수 있어요.','자연 전망','https://www.visitbusan.net/archive/dataSearch/view.nm?dataSid=METADATA019520&menuCd=36']
].map(([city,region,title,memo,themes,source])=>({city,region,title,memo,tags:themes.split(' '),source,address:city+' '+title,kind:'가볼 곳'}))
