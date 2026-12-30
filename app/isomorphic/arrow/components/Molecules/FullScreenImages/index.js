import React, { useState, Suspense, lazy } from "react";
import { useSelector } from "react-redux";
import get from "lodash/get";
import PropTypes from "prop-types";
import "./fullscreenimages.scss";
import { Loading } from "../../Svgs/Loading/loading";
import { HyperLink } from "../../Atoms/Hyperlink";

const Lightbox = lazy(() => import("yet-another-react-lightbox"));

export const FullScreenImages = ({ imageSlug = "", template, element = {}, props }) => {
  const cdnImage = useSelector((state) => get(state, ["qt", "config", "cdn-image"]));
  const [photoIndex, handleImage] = useState(0);
  const [isOpen, handleOpen] = useState(false);
  const deviceWidth = get(global, ["innerWidth"], 0);

  const storyElements = get(element, ["story-elements"], []);
  const hyperlinks = storyElements.map((image) => image.hyperlink);

  const slides = imageSlug
    ? [{ src: `//${cdnImage}/${imageSlug}?w=${deviceWidth}` }]
    : storyElements.map((image) => ({ src: `//${cdnImage}/${image["image-s3-key"]}?w=${deviceWidth}` }));

  const onClickHandler = (index = 0) => {
    handleOpen(true);
    handleImage(typeof index === "number" ? index : 0);
  };
  const onClickKey = imageSlug ? "onClick" : "onClickHandler";

  const onClose = () => {
    handleImage(0);
    handleOpen(false);
  };

  const getHyperLink = () => {
    if (element.hyperlink || hyperlinks[photoIndex]) {
      return <HyperLink key="arr-hyperlink" hyperLink={element.hyperlink || hyperlinks[photoIndex]} />;
    }
    return null;
  };

  const hyperLinkButton = getHyperLink();

  const LoadingScreen = () => {
    return (
      <div>
        <Loading />
      </div>
    );
  };

  return (
    <div>
      {React.createElement(template, {
        [onClickKey]: onClickHandler,
        ...props,
      })}
      {isOpen ? (
        <Suspense fallback={<LoadingScreen />}>
          <Lightbox
            open={isOpen}
            close={onClose}
            index={photoIndex}
            slides={slides}
            on={{ view: ({ index }) => handleImage(index) }}
            toolbar={{ buttons: hyperLinkButton ? [hyperLinkButton, "close"] : ["close"] }}
            className="arr--image-lightbox"
          />
        </Suspense>
      ) : null}
    </div>
  );
};
FullScreenImages.propTypes = {
  imageSlug: PropTypes.string,
  template: PropTypes.func,
  element: PropTypes.shape({
    "story-elements": PropTypes.array,
  }),
  props: PropTypes.object,
};
