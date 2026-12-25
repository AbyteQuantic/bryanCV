import { A11y, Autoplay, Mousewheel, Navigation, Pagination, Parallax } from "swiper/modules";

import "swiper/css";
import "swiper/css/navigation";
import "swiper/css/pagination";

export const sliderProps = {
  milReviewsSlider: {
    modules: [A11y, Autoplay, Navigation, Pagination, Parallax],
    spaceBetween: 30,
    speed: 800,
    parallax: true,
    loop: true,
    autoplay: {
      delay: 5000,
      disableOnInteraction: false,
    },
    navigation: {
      nextEl: '.mil-reviews-next',
      prevEl: '.mil-reviews-prev',
    },
    pagination: {
      el: '.swiper-reviews-pagination',
      clickable: true,
    },
  },
  milPortfolioCarousel: {
    modules: [A11y, Mousewheel, Navigation, Pagination, Parallax],
    spaceBetween: 30,
    speed: 800,
    parallax: true,
    mousewheel: {
      enable: true
    },
    navigation: {
      nextEl: '.mil-portfolio-next',
      prevEl: '.mil-portfolio-prev',
    },
    pagination: {
      el: '.mil-portfolio-pagination',
      type: 'fraction',
    },
    breakpoints: {
      1200: {
        spaceBetween: 90,
      },
    },
  }
};
